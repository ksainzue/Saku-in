<?php
/**
 * [AUTH_API: OVERVIEW] Saku-in Authentication API
 * Menangani endpoint autentikasi: register, login, me (cek sesi), logout,
 * forgot_password, reset_password, change_password, dan update_profile.
 * File: api/auth.php
 */

declare(strict_types=1);

// [AUTH_API: ERROR_CONFIG] Matikan display_errors agar warning/notice PHP tidak merusak respons JSON
ini_set('display_errors', '0');
error_reporting(E_ALL);

// [AUTH_API: INIT] Muat helper DB/session, buka koneksi PDO, dan baca method, body & action
require_once __DIR__ . '/config.php';

$pdo    = getDB();
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$body   = getRequestBody();
$action = $_GET['action'] ?? ($body['action'] ?? 'me');

switch ($action) {
    // =========================================================================
    // [AUTH_API: REGISTER] Pendaftaran akun baru (register.html -> #registerForm)
    // Catatan: tidak membuat sesi otomatis agar user tetap berada di halaman register
    // dan dapat kembali ke halaman login.
    // =========================================================================
    case 'register':
        // [AUTH_API: REGISTER_METHOD] Pastikan request menggunakan metode POST
        if ($method !== 'POST') {
            sendJson(['ok' => false, 'message' => 'Method tidak diizinkan.'], 405);
        }

        // [AUTH_API: REGISTER_INPUT] Ambil dan normalisasi input form registrasi
        $name     = trim((string) ($body['name'] ?? ''));
        $email    = strtolower(trim((string) ($body['email'] ?? '')));
        $password = (string) ($body['password'] ?? '');
        $confirm  = (string) ($body['confirm'] ?? $password);
        $terms    = !empty($body['terms']);

        // [AUTH_API: REGISTER_VALIDATE] Validasi nama, email, password, konfirmasi & terms
        $errors = [];
        if ($name === '' || mb_strlen($name) < 2) {
            $errors['name'] = 'Nama lengkap wajib diisi (min. 2 karakter).';
        } elseif (mb_strlen($name) > 50) {
            $errors['name'] = 'Nama lengkap maksimal 50 karakter.';
        }

        if ($email === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
            $errors['email'] = 'Masukkan alamat email yang valid.';
        }

        if (strlen($password) < 8) {
            $errors['password'] = 'Password minimal 8 karakter.';
        }

        if ($password !== $confirm) {
            $errors['confirm'] = 'Konfirmasi password tidak cocok.';
        }

        if (!$terms && array_key_exists('terms', $body)) {
            $errors['terms'] = 'Kamu harus menyetujui Terms & Conditions.';
        }

        if (!empty($errors)) {
            sendJson([
                'ok'      => false,
                'message' => reset($errors),
                'errors'  => $errors,
            ], 422);
        }

        // [AUTH_API: REGISTER_DUPLICATE] Cek keunikan email pada tabel users
        $chk = $pdo->prepare('SELECT id FROM users WHERE email = :email LIMIT 1');
        $chk->execute(['email' => $email]);
        if ($chk->fetch()) {
            sendJson([
                'ok'      => false,
                'message' => 'Email sudah terdaftar, silakan kembali ke halaman login.',
                'errors'  => ['email' => 'Email sudah terdaftar, silakan kembali ke halaman login.'],
            ], 409);
        }

        // [AUTH_API: REGISTER_SAVE] Generate user_id unik, hash password dengan BCRYPT, simpan user & settings awal
        $firstName = explode(' ', trim($name))[0];
        $slugName  = preg_replace('/[^a-z0-9]/', '', strtolower($firstName));
        if ($slugName === '') {
            $slugName = 'user';
        }

        $stmtCount = $pdo->prepare('SELECT COUNT(*) FROM users WHERE id LIKE :prefix');
        $stmtCount->execute(['prefix' => $slugName . '_%']);
        $nextNum = ((int) $stmtCount->fetchColumn()) + 1;

        $userId = sprintf('%s_%02d', $slugName, $nextNum);
        $hash   = password_hash($password, PASSWORD_BCRYPT);

        $ins = $pdo->prepare('
            INSERT INTO users (id, name, email, password_hash, created_at)
            VALUES (:id, :name, :email, :hash, NOW())
        ');
        $ins->execute([
            'id'    => $userId,
            'name'  => $name,
            'email' => $email,
            'hash'  => $hash,
        ]);

        // Buat baris pengaturan default
        $pdo->prepare('
            INSERT INTO user_settings (user_id, theme, currency, budget_alerts, weekly_report)
            VALUES (:uid, "dark", "IDR", 1, 1)
        ')->execute(['uid' => $userId]);

        $stmtUser = $pdo->prepare('SELECT * FROM users WHERE id = :id LIMIT 1');
        $stmtUser->execute(['id' => $userId]);
        $userRow = (array) $stmtUser->fetch();

        sendJson([
            'ok'      => true,
            'message' => 'Data berhasil disimpan, silakan kembali ke halaman login.',
            'user'    => formatUserRow($userRow),
        ], 201);

    // =========================================================================
    // [AUTH_API: LOGIN] Login pengguna (login.html -> #loginForm)
    // Verifikasi email & password_hash, buat sesi/remember token, lalu kirim data user.
    // =========================================================================
    case 'login':
        if ($method !== 'POST') {
            sendJson(['ok' => false, 'message' => 'Method tidak diizinkan.'], 405);
        }

        $email    = strtolower(trim((string) ($body['email'] ?? '')));
        $password = (string) ($body['password'] ?? '');
        $remember = !empty($body['remember']);

        if ($email === '' || $password === '') {
            sendJson([
                'ok'      => false,
                'message' => 'Email dan password wajib diisi.',
            ], 422);
        }

        $stmt = $pdo->prepare('SELECT * FROM users WHERE email = :email LIMIT 1');
        $stmt->execute(['email' => $email]);
        $userRow = $stmt->fetch();

        if (!$userRow || !password_verify($password, $userRow['password_hash'])) {
            sendJson([
                'ok'      => false,
                'message' => 'Email atau password salah.',
            ], 401);
        }

        $sessionPayload = establishUserSession($pdo, $userRow, $remember);

        sendJson([
            'ok'      => true,
            'message' => 'Login berhasil.',
            'user'    => formatUserRow($userRow),
            'session' => $sessionPayload,
            'data'    => getUserDataPayload($pdo, $userRow['id']),
        ]);

    // =========================================================================
    // [AUTH_API: ME] Cek sesi aktif pengguna saat sinkronisasi / route guard
    // =========================================================================
    case 'me':
        $userRow = getCurrentUser($pdo);
        if (!$userRow) {
            sendJson([
                'ok'            => false,
                'authenticated' => false,
                'message'       => 'Belum login.',
            ], 200);
        }

        sendJson([
            'ok'            => true,
            'authenticated' => true,
            'user'          => formatUserRow($userRow),
            'session'       => [
                'userId'   => $userRow['id'],
                'email'    => $userRow['email'],
                'loginAt'  => $_SESSION['login_at'] ?? date('c'),
                'remember' => (bool) ($_SESSION['remember'] ?? false),
            ],
            'data'          => getUserDataPayload($pdo, $userRow['id']),
        ]);

    // =========================================================================
    // [AUTH_API: LOGOUT] Hapus remember_token, bersihkan session & cookie login
    // =========================================================================
    case 'logout':
        $userRow = getCurrentUser($pdo);
        if ($userRow) {
            $pdo->prepare('UPDATE users SET remember_token = NULL WHERE id = :id')
                ->execute(['id' => $userRow['id']]);
        }

        $_SESSION = [];
        if (ini_get('session.use_cookies')) {
            $params = session_get_cookie_params();
            setcookie(session_name(), '', time() - 42000, $params['path'], $params['domain'], $params['secure'], $params['httponly']);
        }
        session_destroy();

        setcookie(REMEMBER_COOKIE_NAME, '', time() - 3600, '/');

        sendJson([
            'ok'      => true,
            'message' => 'Berhasil logout.',
        ]);

    // =========================================================================
    // [AUTH_API: FORGOT_PASSWORD] Buat token reset password untuk email terdaftar
    // =========================================================================
    case 'forgot_password':
        if ($method !== 'POST') {
            sendJson(['ok' => false, 'message' => 'Method tidak diizinkan.'], 405);
        }

        $email = strtolower(trim((string) ($body['email'] ?? '')));
        if ($email === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
            sendJson([
                'ok'      => false,
                'message' => 'Masukkan alamat email yang valid.',
                'errors'  => ['email' => 'Email tidak valid.'],
            ], 422);
        }

        $stmt = $pdo->prepare('SELECT id, email FROM users WHERE email = :email LIMIT 1');
        $stmt->execute(['email' => $email]);
        $userRow = $stmt->fetch();

        if (!$userRow) {
            sendJson([
                'ok'      => false,
                'message' => 'Email tidak ditemukan pada sistem Saku-in.',
                'errors'  => ['email' => 'Akun dengan email ini tidak ditemukan.'],
            ], 404);
        }

        $rawToken  = bin2hex(random_bytes(16));
        $tokenHash = password_hash($rawToken, PASSWORD_BCRYPT);
        $expiresAt = date('Y-m-d H:i:s', time() + 1800);

        $ins = $pdo->prepare('
            INSERT INTO password_resets (user_id, email, token_hash, expires_at, created_at)
            VALUES (:uid, :email, :th, :exp, NOW())
        ');
        $ins->execute([
            'uid'   => $userRow['id'],
            'email' => $userRow['email'],
            'th'    => $tokenHash,
            'exp'   => $expiresAt,
        ]);

        $_SESSION['reset_email'] = $userRow['email'];
        $_SESSION['reset_token'] = $rawToken;

        sendJson([
            'ok'         => true,
            'message'    => 'Instruksi reset password telah disiapkan.',
            'email'      => $userRow['email'],
            'resetToken' => $rawToken,
        ]);

    // =========================================================================
    // [AUTH_API: RESET_PASSWORD] Validasi token/password baru & perbarui hash di DB
    // =========================================================================
    case 'reset_password':
        if ($method !== 'POST') {
            sendJson(['ok' => false, 'message' => 'Method tidak diizinkan.'], 405);
        }

        $email    = strtolower(trim((string) ($body['email'] ?? ($_SESSION['reset_email'] ?? ''))));
        $token    = (string) ($body['token'] ?? ($_SESSION['reset_token'] ?? ''));
        $password = (string) ($body['password'] ?? '');
        $confirm  = (string) ($body['confirm'] ?? $password);

        if ($email === '') {
            sendJson(['ok' => false, 'message' => 'Email reset tidak ditemukan. Silakan ulangi permintaan reset.'], 422);
        }
        if (strlen($password) < 8) {
            sendJson([
                'ok'      => false,
                'message' => 'Password baru minimal 8 karakter.',
                'errors'  => ['password' => 'Password minimal 8 karakter.'],
            ], 422);
        }
        if ($password !== $confirm) {
            sendJson([
                'ok'      => false,
                'message' => 'Konfirmasi password tidak cocok.',
                'errors'  => ['confirm' => 'Konfirmasi password tidak cocok.'],
            ], 422);
        }

        $stmt = $pdo->prepare('SELECT id FROM users WHERE email = :email LIMIT 1');
        $stmt->execute(['email' => $email]);
        $userRow = $stmt->fetch();
        if (!$userRow) {
            sendJson(['ok' => false, 'message' => 'Akun tidak ditemukan.'], 404);
        }

        if ($token !== '') {
            $stmtReset = $pdo->prepare('
                SELECT * FROM password_resets
                WHERE user_id = :uid AND used_at IS NULL AND expires_at >= NOW()
                ORDER BY id DESC LIMIT 1
            ');
            $stmtReset->execute(['uid' => $userRow['id']]);
            $resetRow = $stmtReset->fetch();
            if ($resetRow && password_verify($token, $resetRow['token_hash'])) {
                $pdo->prepare('UPDATE password_resets SET used_at = NOW() WHERE id = :id')
                    ->execute(['id' => $resetRow['id']]);
            }
        }

        $newHash = password_hash($password, PASSWORD_BCRYPT);
        $pdo->prepare('UPDATE users SET password_hash = :hash, remember_token = NULL WHERE id = :id')
            ->execute(['hash' => $newHash, 'id' => $userRow['id']]);

        unset($_SESSION['reset_email'], $_SESSION['reset_token']);

        sendJson([
            'ok'      => true,
            'message' => 'Password berhasil diperbarui. Silakan login dengan password baru.',
        ]);

    // =========================================================================
    // [AUTH_API: CHANGE_PASSWORD] Ganti password saat user sudah login
    // =========================================================================
    case 'change_password':
        if ($method !== 'POST') {
            sendJson(['ok' => false, 'message' => 'Method tidak diizinkan.'], 405);
        }

        $userRow = getCurrentUser($pdo);
        if (!$userRow) {
            sendJson(['ok' => false, 'message' => 'Sesi login berakhir. Silakan login ulang.'], 401);
        }

        $current  = (string) ($body['current'] ?? '');
        $password = (string) ($body['password'] ?? '');
        $confirm  = (string) ($body['confirm'] ?? $password);

        if ($current === '') {
            sendJson([
                'ok'      => false,
                'message' => 'Password saat ini wajib diisi.',
                'errors'  => ['current' => 'Password saat ini wajib diisi.'],
            ], 422);
        }

        if (!password_verify($current, $userRow['password_hash'])) {
            sendJson([
                'ok'      => false,
                'message' => 'Password saat ini salah.',
                'errors'  => ['current' => 'Password saat ini salah.'],
            ], 401);
        }

        if (strlen($password) < 8) {
            sendJson([
                'ok'      => false,
                'message' => 'Password baru minimal 8 karakter.',
                'errors'  => ['password' => 'Password baru minimal 8 karakter.'],
            ], 422);
        }

        if ($password !== $confirm) {
            sendJson([
                'ok'      => false,
                'message' => 'Konfirmasi password tidak sama.',
                'errors'  => ['confirm' => 'Konfirmasi password tidak sama.'],
            ], 422);
        }

        if ($current === $password) {
            sendJson([
                'ok'      => false,
                'message' => 'Password baru harus berbeda dari password lama.',
                'errors'  => ['password' => 'Password baru harus berbeda dari password lama.'],
            ], 422);
        }

        $newHash = password_hash($password, PASSWORD_BCRYPT);
        $pdo->prepare('UPDATE users SET password_hash = :hash WHERE id = :id')
            ->execute(['hash' => $newHash, 'id' => $userRow['id']]);

        sendJson([
            'ok'      => true,
            'message' => 'Password berhasil diperbarui.',
        ]);

    // =========================================================================
    // [AUTH_API: UPDATE_PROFILE] Perbarui nama, email, phone, dob & avatar user aktif
    // =========================================================================
    case 'update_profile':
        if ($method !== 'POST') {
            sendJson(['ok' => false, 'message' => 'Method tidak diizinkan.'], 405);
        }

        $userRow = getCurrentUser($pdo);
        if (!$userRow) {
            sendJson(['ok' => false, 'message' => 'Sesi login berakhir. Silakan login ulang.'], 401);
        }

        $name   = array_key_exists('name', $body) ? trim((string) $body['name']) : $userRow['name'];
        $email  = array_key_exists('email', $body) ? strtolower(trim((string) $body['email'])) : $userRow['email'];
        $phone  = array_key_exists('phone', $body) ? trim((string) $body['phone']) : ($userRow['phone'] ?? '');
        $dob    = array_key_exists('dob', $body) ? trim((string) $body['dob']) : ($userRow['dob'] ?? '');
        $avatar = array_key_exists('avatar', $body) ? (string) $body['avatar'] : ($userRow['avatar'] ?? '');

        if ($name === '' || mb_strlen($name) < 2) {
            sendJson(['ok' => false, 'message' => 'Nama lengkap minimal 2 karakter.'], 422);
        }
        if ($email === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
            sendJson(['ok' => false, 'message' => 'Format email tidak valid.'], 422);
        }

        if ($email !== strtolower((string) $userRow['email'])) {
            $chk = $pdo->prepare('SELECT id FROM users WHERE email = :email AND id != :id LIMIT 1');
            $chk->execute(['email' => $email, 'id' => $userRow['id']]);
            if ($chk->fetch()) {
                sendJson(['ok' => false, 'message' => 'Email sudah digunakan akun lain.'], 409);
            }
        }

        $upd = $pdo->prepare('
            UPDATE users
            SET name = :name,
                email = :email,
                phone = :phone,
                dob = :dob,
                avatar = :avatar
            WHERE id = :id
        ');
        $upd->execute([
            'name'   => $name,
            'email'  => $email,
            'phone'  => $phone !== '' ? $phone : null,
            'dob'    => $dob !== '' ? $dob : null,
            'avatar' => $avatar !== '' ? $avatar : null,
            'id'     => $userRow['id'],
        ]);

        $stmtFresh = $pdo->prepare('SELECT * FROM users WHERE id = :id LIMIT 1');
        $stmtFresh->execute(['id' => $userRow['id']]);
        $freshUser = (array) $stmtFresh->fetch();

        $_SESSION['user_email'] = $freshUser['email'];

        sendJson([
            'ok'      => true,
            'message' => 'Profil berhasil diperbarui.',
            'user'    => formatUserRow($freshUser),
        ]);

    // [AUTH_API: DEFAULT] Tangani parameter action yang tidak dikenali
    default:
        sendJson(['ok' => false, 'message' => 'Action auth tidak dikenali: ' . $action], 400);
}