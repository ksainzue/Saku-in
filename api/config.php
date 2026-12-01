<?php
/**
 * [CONFIG: OVERVIEW] Saku-in Backend Configuration & Database Helper
 * Mengatur zona waktu, kredensial database MySQL, PHP session & cookie Remember Me,
 * header JSON/CORS, koneksi PDO singleton, middleware auth, evaluasi threshold budget,
 * serta pengambilan seluruh state data user.
 * File: api/config.php
 */

declare(strict_types=1);

// [CONFIG: TIMEZONE] Set zona waktu default aplikasi ke Asia/Jakarta
date_default_timezone_set('Asia/Jakarta');

// [CONFIG: DB_CONSTANTS] Konfigurasi kredensial database (sesuaikan dengan environment lokal/server)
define('DB_HOST', getenv('SAKUIN_DB_HOST') ?: '127.0.0.1');
define('DB_PORT', getenv('SAKUIN_DB_PORT') ?: '3306');
define('DB_NAME', getenv('SAKUIN_DB_NAME') ?: 'sakuin_db');
define('DB_USER', getenv('SAKUIN_DB_USER') ?: 'root');
define('DB_PASS', getenv('SAKUIN_DB_PASS') ?: '');

// [CONFIG: SESSION_CONSTANTS] Konfigurasi nama dan masa berlaku cookie Remember Me
define('REMEMBER_COOKIE_NAME', 'sakuin_remember');
define('REMEMBER_COOKIE_DAYS', 30);

// [CONFIG: SESSION_INIT] Inisialisasi PHP Session yang aman jika belum aktif
if (session_status() === PHP_SESSION_NONE) {
    $isSecure = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off');
    session_set_cookie_params([
        'lifetime' => 0,
        'path'     => '/',
        'domain'   => '',
        'secure'   => $isSecure,
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    session_name('SAKUIN_SESSID');
    session_start();
}

// [CONFIG: HEADERS_CORS] Set header JSON, CORS dinamis & tangani preflight OPTIONS request
header('Content-Type: application/json; charset=utf-8');
if (isset($_SERVER['HTTP_ORIGIN'])) {
    header('Access-Control-Allow-Origin: ' . $_SERVER['HTTP_ORIGIN']);
    header('Access-Control-Allow-Credentials: true');
    header('Access-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS');
    header('Access-Control-Allow-Headers: Content-Type, X-Requested-With, Authorization');
}

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'OPTIONS') {
    http_response_code(204);
    exit;
}

// [CONFIG: GET_DB] Koneksi Singleton PDO ke MySQL dengan mode exception & prepared statement asli
function getDB(): PDO
{
    static $pdo = null;
    if ($pdo instanceof PDO) {
        return $pdo;
    }

    $dsn = sprintf('mysql:host=%s;port=%s;dbname=%s;charset=utf8mb4', DB_HOST, DB_PORT, DB_NAME);
    try {
        $pdo = new PDO($dsn, DB_USER, DB_PASS, [
            PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES   => false,
        ]);
        return $pdo;
    } catch (PDOException $e) {
        sendJson([
            'ok'      => false,
            'message' => 'Gagal terhubung ke database MySQL. Pastikan database `sakuin_db` sudah dibuat dari `database.sql`.',
            'error'   => $e->getMessage(),
        ], 500);
    }
}

// [CONFIG: SEND_JSON] Kirim response JSON dengan status HTTP tertentu lalu hentikan eksekusi
function sendJson(array $payload, int $statusCode = 200): never
{
    http_response_code($statusCode);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

// [CONFIG: REQUEST_BODY] Ambil payload request dari raw JSON body atau fallback ke $_POST
function getRequestBody(): array
{
    $raw = file_get_contents('php://input');
    if ($raw !== false && trim($raw) !== '') {
        $decoded = json_decode($raw, true);
        if (is_array($decoded)) {
            return $decoded;
        }
    }
    return !empty($_POST) ? $_POST : [];
}

// [CONFIG: GENERATE_ID] Generate ID unik ber-prefix agar kompatibel dengan ID di frontend
function generateId(string $prefix = 'id'): string
{
    return $prefix . '_' . bin2hex(random_bytes(8));
}

// [CONFIG: FORMAT_USER] Format baris tabel users ke struktur objek profil yang dipakai frontend
function formatUserRow(array $row): array
{
    return [
        'id'        => $row['id'],
        'name'      => $row['name'],
        'email'     => $row['email'],
        'phone'     => $row['phone'] ?? '',
        'dob'       => $row['dob'] ?? '',
        'avatar'    => $row['avatar'] ?? '',
        'createdAt' => $row['created_at'] ?? date('c'),
    ];
}

// [CONFIG: CURRENT_USER] Cari user aktif berurutan dari Session, cookie Remember Me, lalu header X-User-Id
function getCurrentUser(PDO $pdo): ?array
{
    if (!empty($_SESSION['user_id'])) {
        $stmt = $pdo->prepare('SELECT * FROM users WHERE id = :id LIMIT 1');
        $stmt->execute(['id' => $_SESSION['user_id']]);
        $user = $stmt->fetch();
        if ($user) {
            return $user;
        }
        unset($_SESSION['user_id'], $_SESSION['remember']);
    }

    if (!empty($_COOKIE[REMEMBER_COOKIE_NAME])) {
        $tokenHash = hash('sha256', (string) $_COOKIE[REMEMBER_COOKIE_NAME]);
        $stmt = $pdo->prepare('SELECT * FROM users WHERE remember_token = :token LIMIT 1');
        $stmt->execute(['token' => $tokenHash]);
        $user = $stmt->fetch();
        if ($user) {
            $_SESSION['user_id']  = $user['id'];
            $_SESSION['login_at'] = date('c');
            $_SESSION['remember'] = true;
            return $user;
        }
    }

    $headerUserId = $_SERVER['HTTP_X_USER_ID'] ?? null;
    if (!empty($headerUserId)) {
        $stmt = $pdo->prepare('SELECT * FROM users WHERE id = :id LIMIT 1');
        $stmt->execute(['id' => (string) $headerUserId]);
        $user = $stmt->fetch();
        if ($user) {
            $_SESSION['user_id'] = $user['id'];
            return $user;
        }
    }

    return null;
}

// [CONFIG: REQUIRE_AUTH] Middleware wajib login; kembalikan 401 jika tidak ada user aktif
function requireAuth(PDO $pdo): array
{
    $user = getCurrentUser($pdo);
    if (!$user) {
        sendJson([
            'ok'      => false,
            'message' => 'Sesi telah berakhir atau kamu belum login. Silakan login kembali.',
        ], 401);
    }
    return $user;
}

// [CONFIG: ESTABLISH_SESSION] Regenerasi ID session, simpan session user & atur cookie Remember Me
function establishUserSession(PDO $pdo, array $user, bool $remember = false): array
{
    session_regenerate_id(true);
    $_SESSION['user_id']  = $user['id'];
    $_SESSION['login_at'] = date('c');
    $_SESSION['remember'] = $remember;

    $isSecure = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off');

    if ($remember) {
        $rawToken  = bin2hex(random_bytes(32));
        $tokenHash = hash('sha256', $rawToken);
        $stmt = $pdo->prepare('UPDATE users SET remember_token = :token WHERE id = :id');
        $stmt->execute(['token' => $tokenHash, 'id' => $user['id']]);

        setcookie(REMEMBER_COOKIE_NAME, $rawToken, [
            'expires'  => time() + (REMEMBER_COOKIE_DAYS * 86400),
            'path'     => '/',
            'secure'   => $isSecure,
            'httponly' => true,
            'samesite' => 'Lax',
        ]);
    } else {
        $stmt = $pdo->prepare('UPDATE users SET remember_token = NULL WHERE id = :id');
        $stmt->execute(['id' => $user['id']]);
        setcookie(REMEMBER_COOKIE_NAME, '', [
            'expires'  => time() - 3600,
            'path'     => '/',
            'secure'   => $isSecure,
            'httponly' => true,
            'samesite' => 'Lax',
        ]);
    }

    return [
        'userId'   => $user['id'],
        'email'    => $user['email'],
        'loginAt'  => $_SESSION['login_at'],
        'remember' => $remember,
    ];
}

// [CONFIG: BUDGET_THRESHOLDS] Hitung persentase pemakaian budget (70%, 90%, 100%) & buat notifikasi otomatis
function evaluateBudgetThresholds(PDO $pdo, string $userId, ?string $yearMonth = null): void
{
    $ym = $yearMonth ?: date('Y-m');

    $stmtSet = $pdo->prepare('SELECT budget_alerts FROM user_settings WHERE user_id = :uid LIMIT 1');
    $stmtSet->execute(['uid' => $userId]);
    $setRow = $stmtSet->fetch();
    if ($setRow && (int) $setRow['budget_alerts'] === 0) {
        return;
    }

    $stmtB = $pdo->prepare('
        SELECT * FROM budgets
        WHERE user_id = :uid AND (period_month = :ym OR period_month = "ALL")
    ');
    $stmtB->execute(['uid' => $userId, 'ym' => $ym]);
    $budgets = $stmtB->fetchAll();

    if (!$budgets) {
        return;
    }

    $stmtTx = $pdo->prepare('
        SELECT category, COALESCE(SUM(amount), 0) AS spent
        FROM transactions
        WHERE user_id = :uid
          AND type = "expense"
          AND DATE_FORMAT(tx_date, "%Y-%m") = :ym
        GROUP BY category
    ');
    $stmtTx->execute(['uid' => $userId, 'ym' => $ym]);
    $spentByCat = [];
    foreach ($stmtTx->fetchAll() as $row) {
        $spentByCat[$row['category']] = (float) $row['spent'];
    }

    foreach ($budgets as $b) {
        $limit = (float) $b['amount'];
        if ($limit <= 0) {
            continue;
        }
        $cat   = $b['category'];
        $spent = $spentByCat[$cat] ?? 0.0;
        $pct   = ($spent / $limit) * 100.0;

        $threshold = 0;
        $notifType = 'info';
        if ($pct >= 100) {
            $threshold = 100;
            $notifType = 'danger';
        } elseif ($pct >= 90) {
            $threshold = 90;
            $notifType = 'danger';
        } elseif ($pct >= 70) {
            $threshold = 70;
            $notifType = 'warning';
        }

        if ($threshold > 0) {
            $metaKey = sprintf('budget_%s_%s_%d', $cat, $ym, $threshold);
            $chk = $pdo->prepare('SELECT id FROM notifications WHERE user_id = :uid AND meta_key = :mk LIMIT 1');
            $chk->execute(['uid' => $userId, 'mk' => $metaKey]);
            if (!$chk->fetch()) {
                $pctFormatted   = number_format($pct, 0, ',', '.');
                $spentFormatted = 'Rp' . number_format($spent, 0, ',', '.');
                $limitFormatted = 'Rp' . number_format($limit, 0, ',', '.');

                $title = $threshold >= 100
                    ? "Budget {$cat} Mencapai {$pctFormatted}%!"
                    : "Peringatan Budget {$cat} ({$threshold}%)";
                $msg = "Pemakaian kategori {$cat} bulan ini telah mencapai {$spentFormatted} dari batas {$limitFormatted} ({$pctFormatted}%).";

                $ins = $pdo->prepare('
                    INSERT INTO notifications (id, user_id, type, title, message, is_read, meta_key, created_at)
                    VALUES (:id, :uid, :type, :title, :message, 0, :mk, NOW())
                ');
                $ins->execute([
                    'id'      => generateId('ntf'),
                    'uid'     => $userId,
                    'type'    => $notifType,
                    'title'   => $title,
                    'message' => $msg,
                    'mk'      => $metaKey,
                ]);
            }

            if ($threshold > (int) $b['last_notified_threshold']) {
                $upd = $pdo->prepare('UPDATE budgets SET last_notified_threshold = :th WHERE id = :id');
                $upd->execute(['th' => $threshold, 'id' => $b['id']]);
            }
        }
    }
}

// [CONFIG: DATA_PAYLOAD] Ambil & format transactions, budgets, goals, notifications & settings user
function getUserDataPayload(PDO $pdo, string $userId): array
{
    // [CONFIG: PAYLOAD_TRANSACTIONS] Ambil riwayat transaksi user diurutkan tanggal & waktu input terbaru
    $stmtTx = $pdo->prepare('
        SELECT id, type, title, category, amount, payment_method, tx_date, notes, created_at
        FROM transactions
        WHERE user_id = :uid
        ORDER BY tx_date DESC, created_at DESC
    ');
    $stmtTx->execute(['uid' => $userId]);
    $transactions = [];
    foreach ($stmtTx->fetchAll() as $r) {
        $transactions[] = [
            'id'            => $r['id'],
            'type'          => $r['type'],
            'title'         => $r['title'],
            'description'   => $r['title'],
            'category'      => $r['category'],
            'amount'        => (float) $r['amount'],
            'paymentMethod' => $r['payment_method'],
            'method'        => $r['payment_method'],
            'date'          => $r['tx_date'],
            'notes'         => $r['notes'] ?? '',
            'note'          => $r['notes'] ?? '',
            'createdAt'     => $r['created_at'],
        ];
    }

    // [CONFIG: PAYLOAD_BUDGETS] Ambil daftar budget kategori user
    $stmtB = $pdo->prepare('
        SELECT id, category, amount, period_month, start_date, end_date, recurring, last_notified_threshold, created_at
        FROM budgets
        WHERE user_id = :uid
        ORDER BY category ASC
    ');
    $stmtB->execute(['uid' => $userId]);
    $budgets = [];
    foreach ($stmtB->fetchAll() as $r) {
        $ym    = $r['period_month'] ?: date('Y-m');
        $sDate = !empty($r['start_date']) ? $r['start_date'] : ($ym . '-01');
        $eDate = !empty($r['end_date']) ? $r['end_date'] : date('Y-m-t', strtotime($sDate));

        $budgets[] = [
            'id'                    => $r['id'],
            'category'              => $r['category'],
            'amount'                => (float) $r['amount'],
            'limit'                 => (float) $r['amount'],
            'month'                 => $ym,
            'startDate'             => $sDate,
            'endDate'               => $eDate,
            'recurring'             => isset($r['recurring']) ? (bool) $r['recurring'] : true,
            'lastNotifiedThreshold' => (int) $r['last_notified_threshold'],
            'createdAt'             => $r['created_at'],
        ];
    }

    // [CONFIG: PAYLOAD_GOALS] Ambil daftar target tabungan / goals user
    $stmtG = $pdo->prepare('
        SELECT id, name, target_amount, current_amount, deadline, icon, color, notes, created_at
        FROM goals
        WHERE user_id = :uid
        ORDER BY deadline ASC, created_at DESC
    ');
    $stmtG->execute(['uid' => $userId]);
    $goals = [];
    foreach ($stmtG->fetchAll() as $r) {
        $target  = (float) $r['target_amount'];
        $current = (float) $r['current_amount'];
        $goals[] = [
            'id'            => $r['id'],
            'name'          => $r['name'],
            'title'         => $r['name'],
            'targetAmount'  => $target,
            'target'        => $target,
            'currentAmount' => $current,
            'current'       => $current,
            'saved'         => $current,
            'deadline'      => $r['deadline'] ?? '',
            'targetDate'    => $r['deadline'] ?? '',
            'icon'          => $r['icon'] ?? 'target',
            'color'         => $r['color'] ?? '#3b82f6',
            'notes'         => $r['notes'] ?? '',
            'createdAt'     => $r['created_at'],
        ];
    }

    // [CONFIG: PAYLOAD_NOTIFICATIONS] Ambil maksimal 50 notifikasi terbaru user
    $stmtN = $pdo->prepare('
        SELECT id, type, title, message, is_read, created_at
        FROM notifications
        WHERE user_id = :uid
        ORDER BY created_at DESC
        LIMIT 50
    ');
    $stmtN->execute(['uid' => $userId]);
    $notifications = [];
    foreach ($stmtN->fetchAll() as $r) {
        $notifications[] = [
            'id'        => $r['id'],
            'type'      => $r['type'],
            'title'     => $r['title'],
            'message'   => $r['message'],
            'read'      => (bool) $r['is_read'],
            'createdAt' => $r['created_at'],
        ];
    }

    // [CONFIG: PAYLOAD_SETTINGS] Ambil pengaturan aplikasi user & decode notif_json bila ada
    $stmtS = $pdo->prepare('SELECT * FROM user_settings WHERE user_id = :uid LIMIT 1');
    $stmtS->execute(['uid' => $userId]);
    $sRow = $stmtS->fetch();
    $notifDecoded = !empty($sRow['notif_json']) ? json_decode((string) $sRow['notif_json'], true) : null;
    $settings = [
        'theme'                => $sRow['theme'] ?? 'system',
        'currency'             => $sRow['currency'] ?? 'IDR',
        'defaultCategory'      => $sRow['default_category'] ?? 'Food & Dining',
        'defaultPaymentMethod' => $sRow['default_payment_method'] ?? 'Cash',
        'monthlyIncomeTarget'  => isset($sRow['monthly_income_target']) ? (float) $sRow['monthly_income_target'] : 0.0,
        'monthlySavingsTarget' => isset($sRow['monthly_savings_target']) ? (float) $sRow['monthly_savings_target'] : 0.0,
        'budgetAlerts'         => isset($sRow['budget_alerts']) ? (bool) $sRow['budget_alerts'] : true,
        'weeklyReport'         => isset($sRow['weekly_report']) ? (bool) $sRow['weekly_report'] : true,
        'notif'                => is_array($notifDecoded) ? $notifDecoded : [
            'budget'      => true,
            'goal'        => true,
            'monthly'     => true,
            'transaction' => true,
        ],
    ];

    return [
        'transactions'  => $transactions,
        'budgets'       => $budgets,
        'goals'         => $goals,
        'notifications' => $notifications,
        'settings'      => $settings,
    ];
}
