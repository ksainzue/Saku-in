<?php
/**
 * [API: OVERVIEW] Saku-in Main REST API
 * Menangani endpoint resource utama: state/store sync, transactions, budgets,
 * goals, notifications, profile, dan settings terhubung ke MySQL via PDO.
 * File: api/api.php
 */

declare(strict_types=1);

// [API: ERROR_CONFIG] Matikan display_errors agar warning/notice PHP tidak merusak output JSON
ini_set('display_errors', '0');
error_reporting(E_ALL);

// [API: INIT] Muat konfigurasi/helper DB & auth, validasi user aktif, lalu baca request
require_once __DIR__ . '/config.php';

$pdo      = getDB();
$user     = requireAuth($pdo);
$userId   = (string) $user['id'];
$method   = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$body     = getRequestBody();
$resource = $_GET['resource'] ?? ($body['resource'] ?? 'state');

switch ($resource) {
    // =========================================================================
    // [API: STATE] Sinkronisasi penuh Store (GET ambil payload; POST/PUT simpan state)
    // =========================================================================
    case 'state':
        // [API: STATE_GET] Kembalikan profil user dan seluruh payload data dari database
        if ($method === 'GET') {
            sendJson([
                'ok'   => true,
                'user' => formatUserRow($user),
                'data' => getUserDataPayload($pdo, $userId),
            ]);
        }

        // [API: STATE_SYNC] Sinkronkan transactions, budgets, goals & settings dalam 1 transaksi DB
        if ($method === 'POST' || $method === 'PUT') {
            $payload = isset($body['data']) && is_array($body['data']) ? $body['data'] : $body;
            $pdo->beginTransaction();

            try {
                // [API: STATE_TRANSACTIONS] Ganti daftar transaksi user lalu insert ulang sesuai payload
                if (isset($payload['transactions']) && is_array($payload['transactions'])) {
                    $pdo->prepare('DELETE FROM transactions WHERE user_id = :uid')->execute(['uid' => $userId]);
                    $insTx = $pdo->prepare('
                        INSERT INTO transactions (id, user_id, type, title, category, amount, payment_method, tx_date, notes, created_at)
                        VALUES (:id, :uid, :type, :title, :cat, :amt, :method, :tx_date, :notes, :created_at)
                    ');
                    foreach ($payload['transactions'] as $tx) {
                        $createdAtVal = date('Y-m-d H:i:s');
                        if (!empty($tx['createdAt'])) {
                            if (is_numeric($tx['createdAt'])) {
                                $sec = (int) ($tx['createdAt'] > 1e11 ? ($tx['createdAt'] / 1000) : $tx['createdAt']);
                                $createdAtVal = date('Y-m-d H:i:s', $sec);
                            } elseif ($ts = strtotime((string) $tx['createdAt'])) {
                                $createdAtVal = date('Y-m-d H:i:s', $ts);
                            }
                        }
                        $insTx->execute([
                            'id'         => !empty($tx['id']) ? (string) $tx['id'] : generateId('tx'),
                            'uid'        => $userId,
                            'type'       => (($tx['type'] ?? 'expense') === 'income') ? 'income' : 'expense',
                            'title'      => (string) ($tx['title'] ?? $tx['description'] ?? $tx['category'] ?? 'Transaksi'),
                            'cat'        => (string) ($tx['category'] ?? 'Other'),
                            'amt'        => (float) ($tx['amount'] ?? 0),
                            'method'     => (string) ($tx['paymentMethod'] ?? $tx['method'] ?? 'Cash'),
                            'tx_date'    => substr((string) ($tx['date'] ?? date('Y-m-d')), 0, 10),
                            'notes'      => (string) ($tx['notes'] ?? $tx['note'] ?? ''),
                            'created_at' => $createdAtVal,
                        ]);
                    }
                }

                // [API: STATE_BUDGETS] Ganti daftar budget user (mendukung format angka per kategori maupun array objek)
                if (isset($payload['budgets']) && is_array($payload['budgets'])) {
                    $pdo->prepare('DELETE FROM budgets WHERE user_id = :uid')->execute(['uid' => $userId]);
                    $insB = $pdo->prepare('
                        INSERT INTO budgets (id, user_id, category, amount, period_month, start_date, end_date, recurring, last_notified_threshold, created_at)
                        VALUES (:id, :uid, :cat, :amt, :ym, :sdate, :edate, :rec, :th, NOW())
                    ');
                    foreach ($payload['budgets'] as $catKey => $b) {
                        if (is_numeric($b)) {
                            $ym = date('Y-m');
                            $insB->execute([
                                'id'    => generateId('bdg'),
                                'uid'   => $userId,
                                'cat'   => (string) $catKey,
                                'amt'   => (float) $b,
                                'ym'    => $ym,
                                'sdate' => date('Y-m-01'),
                                'edate' => date('Y-m-t'),
                                'rec'   => 1,
                                'th'    => 0,
                            ]);
                        } elseif (is_array($b)) {
                            $sDate = !empty($b['startDate']) ? substr((string) $b['startDate'], 0, 10) : date('Y-m-01');
                            $eDate = !empty($b['endDate']) ? substr((string) $b['endDate'], 0, 10) : date('Y-m-t');
                            $ym    = !empty($b['month']) ? (string) $b['month'] : substr($sDate, 0, 7);
                            $rec   = isset($b['recurring']) ? ($b['recurring'] ? 1 : 0) : 1;

                            $insB->execute([
                                'id'    => !empty($b['id']) ? (string) $b['id'] : generateId('bdg'),
                                'uid'   => $userId,
                                'cat'   => (string) ($b['category'] ?? $catKey),
                                'amt'   => (float) ($b['limit'] ?? $b['amount'] ?? 0),
                                'ym'    => $ym,
                                'sdate' => $sDate,
                                'edate' => $eDate,
                                'rec'   => $rec,
                                'th'    => (int) ($b['lastNotifiedThreshold'] ?? 0),
                            ]);
                        }
                    }
                }

                // [API: STATE_GOALS] Ganti daftar target tabungan (goals) user
                if (isset($payload['goals']) && is_array($payload['goals'])) {
                    $pdo->prepare('DELETE FROM goals WHERE user_id = :uid')->execute(['uid' => $userId]);
                    $insG = $pdo->prepare('
                        INSERT INTO goals (id, user_id, name, target_amount, current_amount, deadline, icon, color, notes, created_at)
                        VALUES (:id, :uid, :name, :target, :current, :deadline, :icon, :color, :notes, NOW())
                    ');
                    foreach ($payload['goals'] as $g) {
                        $deadline = !empty($g['deadline']) ? substr((string) $g['deadline'], 0, 10)
                            : (!empty($g['targetDate']) ? substr((string) $g['targetDate'], 0, 10) : null);
                        $targetVal  = is_numeric($g['target'] ?? null) ? (float) $g['target'] : (float) ($g['targetAmount'] ?? 0);
                        $currentVal = is_numeric($g['current'] ?? null) ? (float) $g['current'] : (float) ($g['currentAmount'] ?? $g['saved'] ?? 0);

                        $insG->execute([
                            'id'       => !empty($g['id']) ? (string) $g['id'] : generateId('goal'),
                            'uid'      => $userId,
                            'name'     => (string) ($g['name'] ?? $g['title'] ?? 'Target Tabungan'),
                            'target'   => $targetVal,
                            'current'  => $currentVal,
                            'deadline' => $deadline ?: null,
                            'icon'     => (string) ($g['icon'] ?? 'target'),
                            'color'    => (string) ($g['color'] ?? '#3b82f6'),
                            'notes'    => (string) ($g['notes'] ?? ''),
                        ]);
                    }
                }

                // [API: STATE_SETTINGS] Insert/update pengaturan user (tema, mata uang, target & notifikasi)
                if (isset($payload['settings']) && is_array($payload['settings'])) {
                    $s = $payload['settings'];
                    $theme = in_array($s['theme'] ?? 'system', ['light', 'dark', 'system'], true) ? $s['theme'] : 'system';
                    $notifJson = isset($s['notif']) && is_array($s['notif']) ? json_encode($s['notif']) : null;
                    $pdo->prepare('
                        INSERT INTO user_settings (
                            user_id, theme, currency, default_category, default_payment_method,
                            monthly_income_target, monthly_savings_target, budget_alerts, weekly_report, notif_json
                        )
                        VALUES (:uid, :theme, :curr, :dcat, :dpay, :mit, :mst, :ba, :wr, :njson)
                        ON DUPLICATE KEY UPDATE
                            theme = VALUES(theme),
                            currency = VALUES(currency),
                            default_category = VALUES(default_category),
                            default_payment_method = VALUES(default_payment_method),
                            monthly_income_target = VALUES(monthly_income_target),
                            monthly_savings_target = VALUES(monthly_savings_target),
                            budget_alerts = VALUES(budget_alerts),
                            weekly_report = VALUES(weekly_report),
                            notif_json = COALESCE(VALUES(notif_json), notif_json)
                    ')->execute([
                        'uid'   => $userId,
                        'theme' => $theme,
                        'curr'  => (string) ($s['currency'] ?? 'IDR'),
                        'dcat'  => (string) ($s['defaultCategory'] ?? 'Food & Dining'),
                        'dpay'  => (string) ($s['defaultPaymentMethod'] ?? 'Cash'),
                        'mit'   => (float) ($s['monthlyIncomeTarget'] ?? 0),
                        'mst'   => (float) ($s['monthlySavingsTarget'] ?? 0),
                        'ba'    => !empty($s['budgetAlerts']) ? 1 : 0,
                        'wr'    => !empty($s['weeklyReport']) ? 1 : 0,
                        'njson' => $notifJson,
                    ]);
                }

                // [API: STATE_COMMIT] Commit transaksi DB lalu evaluasi ambang batas budget
                $pdo->commit();
                evaluateBudgetThresholds($pdo, $userId);

                sendJson([
                    'ok'      => true,
                    'message' => 'Data berhasil disinkronkan ke server.',
                    'data'    => getUserDataPayload($pdo, $userId),
                ]);
            } catch (Throwable $e) {
                $pdo->rollBack();
                sendJson([
                    'ok'      => false,
                    'message' => 'Gagal menyinkronkan data.',
                    'error'   => $e->getMessage(),
                ], 500);
            }
        }
        break;

    // =========================================================================
    // [API: TRANSACTIONS] Operasi CRUD transaksi pemasukan & pengeluaran
    // =========================================================================
    case 'transactions':
        // [API: TRANSACTIONS_LIST] Ambil seluruh transaksi milik user
        if ($method === 'GET') {
            $data = getUserDataPayload($pdo, $userId);
            sendJson(['ok' => true, 'transactions' => $data['transactions']]);
        }

        // [API: TRANSACTIONS_CREATE] Tambah transaksi baru & cek batas budget jika tipe expense
        if ($method === 'POST') {
            $type   = (($body['type'] ?? 'expense') === 'income') ? 'income' : 'expense';
            $title  = trim((string) ($body['title'] ?? $body['description'] ?? ''));
            $cat    = trim((string) ($body['category'] ?? 'Other'));
            $amount = (float) ($body['amount'] ?? 0);
            $payMethod = trim((string) ($body['paymentMethod'] ?? $body['method'] ?? 'Cash'));
            $txDate = substr((string) ($body['date'] ?? date('Y-m-d')), 0, 10);
            $notes  = trim((string) ($body['notes'] ?? $body['note'] ?? ''));

            if ($title === '') {
                $title = $cat;
            }
            if ($amount <= 0) {
                sendJson(['ok' => false, 'message' => 'Nominal transaksi harus lebih dari Rp0.'], 422);
            }

            $txId = !empty($body['id']) ? (string) $body['id'] : generateId('tx');
            $stmt = $pdo->prepare('
                INSERT INTO transactions (id, user_id, type, title, category, amount, payment_method, tx_date, notes, created_at)
                VALUES (:id, :uid, :type, :title, :cat, :amt, :method, :tx_date, :notes, NOW())
            ');
            $stmt->execute([
                'id'      => $txId,
                'uid'     => $userId,
                'type'    => $type,
                'title'   => $title,
                'cat'     => $cat,
                'amt'     => $amount,
                'method'  => $payMethod,
                'tx_date' => $txDate,
                'notes'   => $notes,
            ]);

            if ($type === 'expense') {
                evaluateBudgetThresholds($pdo, $userId, substr($txDate, 0, 7));
            }

            sendJson([
                'ok'      => true,
                'message' => 'Transaksi berhasil ditambahkan.',
                'data'    => getUserDataPayload($pdo, $userId),
            ], 201);
        }

        // [API: TRANSACTIONS_UPDATE] Perbarui transaksi berdasarkan ID milik user aktif
        if ($method === 'PUT' || $method === 'PATCH') {
            $txId = (string) ($_GET['id'] ?? $body['id'] ?? '');
            if ($txId === '') {
                sendJson(['ok' => false, 'message' => 'ID transaksi wajib disertakan.'], 422);
            }

            $type      = (($body['type'] ?? 'expense') === 'income') ? 'income' : 'expense';
            $title     = trim((string) ($body['title'] ?? $body['description'] ?? 'Transaksi'));
            $cat       = trim((string) ($body['category'] ?? 'Other'));
            $amount    = (float) ($body['amount'] ?? 0);
            $payMethod = trim((string) ($body['paymentMethod'] ?? $body['method'] ?? 'Cash'));
            $txDate    = substr((string) ($body['date'] ?? date('Y-m-d')), 0, 10);
            $notes     = trim((string) ($body['notes'] ?? $body['note'] ?? ''));

            $stmt = $pdo->prepare('
                UPDATE transactions
                SET type = :type, title = :title, category = :cat, amount = :amt,
                    payment_method = :method, tx_date = :tx_date, notes = :notes
                WHERE id = :id AND user_id = :uid
            ');
            $stmt->execute([
                'type'    => $type,
                'title'   => $title,
                'cat'     => $cat,
                'amt'     => $amount,
                'method'  => $payMethod,
                'tx_date' => $txDate,
                'notes'   => $notes,
                'id'      => $txId,
                'uid'     => $userId,
            ]);

            evaluateBudgetThresholds($pdo, $userId, substr($txDate, 0, 7));

            sendJson([
                'ok'      => true,
                'message' => 'Transaksi berhasil diperbarui.',
                'data'    => getUserDataPayload($pdo, $userId),
            ]);
        }

        // [API: TRANSACTIONS_DELETE] Hapus transaksi berdasarkan ID milik user aktif
        if ($method === 'DELETE') {
            $txId = (string) ($_GET['id'] ?? $body['id'] ?? '');
            if ($txId === '') {
                sendJson(['ok' => false, 'message' => 'ID transaksi wajib disertakan.'], 422);
            }

            $pdo->prepare('DELETE FROM transactions WHERE id = :id AND user_id = :uid')
                ->execute(['id' => $txId, 'uid' => $userId]);

            sendJson([
                'ok'      => true,
                'message' => 'Transaksi berhasil dihapus.',
                'data'    => getUserDataPayload($pdo, $userId),
            ]);
        }
        break;

    // =========================================================================
    // [API: BUDGETS] Operasi CRUD batas anggaran per kategori & periode
    // =========================================================================
    case 'budgets':
        // [API: BUDGETS_LIST] Ambil seluruh data budget user
        if ($method === 'GET') {
            $data = getUserDataPayload($pdo, $userId);
            sendJson(['ok' => true, 'budgets' => $data['budgets']]);
        }

        // [API: BUDGETS_UPSERT] Simpan/perbarui budget kategori & reset status notifikasi threshold
        if ($method === 'POST' || $method === 'PUT') {
            $cat    = trim((string) ($body['category'] ?? ''));
            $amount = (float) ($body['limit'] ?? $body['amount'] ?? 0);
            $sDate  = !empty($body['startDate']) ? substr((string) $body['startDate'], 0, 10) : date('Y-m-01');
            $eDate  = !empty($body['endDate']) ? substr((string) $body['endDate'], 0, 10) : date('Y-m-t');
            $ym     = trim((string) ($body['month'] ?? substr($sDate, 0, 7)));
            $rec    = isset($body['recurring']) ? ($body['recurring'] ? 1 : 0) : 1;

            if ($cat === '' || $amount < 0) {
                sendJson(['ok' => false, 'message' => 'Kategori dan nominal budget harus valid.'], 422);
            }

            $stmt = $pdo->prepare('
                INSERT INTO budgets (id, user_id, category, amount, period_month, start_date, end_date, recurring, last_notified_threshold, created_at)
                VALUES (:id, :uid, :cat, :amt, :ym, :sdate, :edate, :rec, 0, NOW())
                ON DUPLICATE KEY UPDATE
                    amount = VALUES(amount),
                    period_month = VALUES(period_month),
                    start_date = VALUES(start_date),
                    end_date = VALUES(end_date),
                    recurring = VALUES(recurring),
                    last_notified_threshold = 0,
                    updated_at = NOW()
            ');
            $stmt->execute([
                'id'    => !empty($body['id']) ? (string) $body['id'] : generateId('bdg'),
                'uid'   => $userId,
                'cat'   => $cat,
                'amt'   => $amount,
                'ym'    => $ym,
                'sdate' => $sDate,
                'edate' => $eDate,
                'rec'   => $rec,
            ]);

            evaluateBudgetThresholds($pdo, $userId, $ym === 'ALL' ? date('Y-m') : $ym);

            sendJson([
                'ok'      => true,
                'message' => "Budget {$cat} berhasil disimpan.",
                'data'    => getUserDataPayload($pdo, $userId),
            ]);
        }

        // [API: BUDGETS_DELETE] Hapus budget berdasarkan ID atau nama kategori
        if ($method === 'DELETE') {
            $idOrCat = (string) ($_GET['id'] ?? $body['id'] ?? $body['category'] ?? '');
            $pdo->prepare('DELETE FROM budgets WHERE user_id = :uid AND (id = :val OR category = :val)')
                ->execute(['uid' => $userId, 'val' => $idOrCat]);

            sendJson([
                'ok'      => true,
                'message' => 'Budget berhasil dihapus.',
                'data'    => getUserDataPayload($pdo, $userId),
            ]);
        }
        break;

    // =========================================================================
    // [API: GOALS] Operasi CRUD target tabungan / goals
    // =========================================================================
    case 'goals':
        // [API: GOALS_LIST] Ambil seluruh goal tabungan milik user
        if ($method === 'GET') {
            $data = getUserDataPayload($pdo, $userId);
            sendJson(['ok' => true, 'goals' => $data['goals']]);
        }

        // [API: GOALS_CREATE] Buat goal tabungan baru
        if ($method === 'POST') {
            $name     = trim((string) ($body['name'] ?? $body['title'] ?? ''));
            $target   = is_numeric($body['target'] ?? null) ? (float) $body['target'] : (float) ($body['targetAmount'] ?? 0);
            $current  = is_numeric($body['current'] ?? null) ? (float) $body['current'] : (float) ($body['currentAmount'] ?? $body['saved'] ?? 0);
            $deadline = !empty($body['deadline']) ? substr((string) $body['deadline'], 0, 10)
                : (!empty($body['targetDate']) ? substr((string) $body['targetDate'], 0, 10) : null);
            $icon     = trim((string) ($body['icon'] ?? 'target'));
            $color    = trim((string) ($body['color'] ?? '#3b82f6'));
            $notes    = trim((string) ($body['notes'] ?? ''));

            if ($name === '' || $target <= 0) {
                sendJson(['ok' => false, 'message' => 'Nama goal dan target tabungan harus diisi dengan benar.'], 422);
            }

            $goalId = !empty($body['id']) ? (string) $body['id'] : generateId('goal');
            $pdo->prepare('
                INSERT INTO goals (id, user_id, name, target_amount, current_amount, deadline, icon, color, notes, created_at)
                VALUES (:id, :uid, :name, :target, :current, :deadline, :icon, :color, :notes, NOW())
            ')->execute([
                'id'       => $goalId,
                'uid'      => $userId,
                'name'     => $name,
                'target'   => $target,
                'current'  => $current,
                'deadline' => $deadline,
                'icon'     => $icon,
                'color'    => $color,
                'notes'    => $notes,
            ]);

            sendJson([
                'ok'      => true,
                'message' => 'Goal tabungan berhasil dibuat.',
                'data'    => getUserDataPayload($pdo, $userId),
            ], 201);
        }

        // [API: GOALS_UPDATE] Tambah nominal tabungan (addAmount) atau edit detail goal
        if ($method === 'PUT' || $method === 'PATCH') {
            $goalId = (string) ($_GET['id'] ?? $body['id'] ?? '');
            if ($goalId === '') {
                sendJson(['ok' => false, 'message' => 'ID goal wajib disertakan.'], 422);
            }

            if (isset($body['addAmount'])) {
                $add = (float) $body['addAmount'];
                $pdo->prepare('
                    UPDATE goals SET current_amount = GREATEST(0, current_amount + :add)
                    WHERE id = :id AND user_id = :uid
                ')->execute(['add' => $add, 'id' => $goalId, 'uid' => $userId]);
            } else {
                $name     = trim((string) ($body['name'] ?? $body['title'] ?? 'Goal'));
                $target   = (float) ($body['targetAmount'] ?? $body['target'] ?? 0);
                $current  = (float) ($body['currentAmount'] ?? $body['saved'] ?? 0);
                $deadline = !empty($body['deadline']) ? substr((string) $body['deadline'], 0, 10)
                    : (!empty($body['targetDate']) ? substr((string) $body['targetDate'], 0, 10) : null);
                $icon     = trim((string) ($body['icon'] ?? 'target'));
                $color    = trim((string) ($body['color'] ?? '#3b82f6'));
                $notes    = trim((string) ($body['notes'] ?? ''));

                $pdo->prepare('
                    UPDATE goals
                    SET name = :name, target_amount = :target, current_amount = :current,
                        deadline = :deadline, icon = :icon, color = :color, notes = :notes
                    WHERE id = :id AND user_id = :uid
                ')->execute([
                    'name'     => $name,
                    'target'   => $target,
                    'current'  => $current,
                    'deadline' => $deadline,
                    'icon'     => $icon,
                    'color'    => $color,
                    'notes'    => $notes,
                    'id'       => $goalId,
                    'uid'      => $userId,
                ]);
            }

            sendJson([
                'ok'      => true,
                'message' => 'Goal tabungan berhasil diperbarui.',
                'data'    => getUserDataPayload($pdo, $userId),
            ]);
        }

        // [API: GOALS_DELETE] Hapus goal tabungan berdasarkan ID
        if ($method === 'DELETE') {
            $goalId = (string) ($_GET['id'] ?? $body['id'] ?? '');
            $pdo->prepare('DELETE FROM goals WHERE id = :id AND user_id = :uid')
                ->execute(['id' => $goalId, 'uid' => $userId]);

            sendJson([
                'ok'      => true,
                'message' => 'Goal tabungan berhasil dihapus.',
                'data'    => getUserDataPayload($pdo, $userId),
            ]);
        }
        break;

    // =========================================================================
    // [API: NOTIFICATIONS] Kelola status baca & pembersihan notifikasi
    // =========================================================================
    case 'notifications':
        // [API: NOTIFICATIONS_LIST] Ambil daftar notifikasi user
        if ($method === 'GET') {
            $data = getUserDataPayload($pdo, $userId);
            sendJson(['ok' => true, 'notifications' => $data['notifications']]);
        }

        // [API: NOTIFICATIONS_READ] Tandai satu notifikasi atau semua notifikasi sudah dibaca
        if ($method === 'PATCH' || $method === 'PUT' || $method === 'POST') {
            $notifId = (string) ($_GET['id'] ?? $body['id'] ?? '');
            if ($notifId !== '') {
                $pdo->prepare('UPDATE notifications SET is_read = 1 WHERE id = :id AND user_id = :uid')
                    ->execute(['id' => $notifId, 'uid' => $userId]);
            } else {
                $pdo->prepare('UPDATE notifications SET is_read = 1 WHERE user_id = :uid')
                    ->execute(['uid' => $userId]);
            }
            sendJson([
                'ok'      => true,
                'message' => 'Notifikasi ditandai sudah dibaca.',
                'data'    => getUserDataPayload($pdo, $userId),
            ]);
        }

        // [API: NOTIFICATIONS_CLEAR] Hapus seluruh notifikasi user
        if ($method === 'DELETE') {
            $pdo->prepare('DELETE FROM notifications WHERE user_id = :uid')
                ->execute(['uid' => $userId]);
            sendJson([
                'ok'      => true,
                'message' => 'Semua notifikasi dibersihkan.',
                'data'    => getUserDataPayload($pdo, $userId),
            ]);
        }
        break;

    // =========================================================================
    // [API: PROFILE] Pembaruan data profil, avatar & ganti password
    // =========================================================================
    case 'profile':
        // [API: PROFILE_GET] Ambil data profil user aktif
        if ($method === 'GET') {
            sendJson(['ok' => true, 'user' => formatUserRow($user)]);
        }

        // [API: PROFILE_UPDATE] Perbarui nama, email, telepon, tanggal lahir & avatar
        if ($method === 'PUT' || ($method === 'POST' && ($body['subaction'] ?? '') !== 'change_password')) {
            $name   = trim((string) ($body['name'] ?? $user['name']));
            $email  = strtolower(trim((string) ($body['email'] ?? $user['email'])));
            $phone  = trim((string) ($body['phone'] ?? ($user['phone'] ?? '')));
            $dob    = !empty($body['dob']) ? substr((string) $body['dob'], 0, 10) : null;
            $avatar = isset($body['avatar']) ? (string) $body['avatar'] : ($user['avatar'] ?? null);

            if ($name === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
                sendJson(['ok' => false, 'message' => 'Nama dan email wajib valid.'], 422);
            }

            $chk = $pdo->prepare('SELECT id FROM users WHERE email = :email AND id != :id LIMIT 1');
            $chk->execute(['email' => $email, 'id' => $userId]);
            if ($chk->fetch()) {
                sendJson(['ok' => false, 'message' => 'Email tersebut sudah digunakan oleh akun lain.'], 409);
            }

            $pdo->prepare('
                UPDATE users
                SET name = :name, email = :email, phone = :phone, dob = :dob, avatar = :avatar
                WHERE id = :id
            ')->execute([
                'name'   => $name,
                'email'  => $email,
                'phone'  => $phone,
                'dob'    => $dob,
                'avatar' => $avatar,
                'id'     => $userId,
            ]);

            $stmtU = $pdo->prepare('SELECT * FROM users WHERE id = :id LIMIT 1');
            $stmtU->execute(['id' => $userId]);
            $updatedUser = (array) $stmtU->fetch();

            sendJson([
                'ok'      => true,
                'message' => 'Profil berhasil diperbarui.',
                'user'    => formatUserRow($updatedUser),
            ]);
        }

        // [API: PROFILE_PASSWORD] Verifikasi password lama lalu simpan hash password baru
        if ($method === 'POST' && ($body['subaction'] ?? '') === 'change_password') {
            $currentPass = (string) ($body['currentPassword'] ?? '');
            $newPass     = (string) ($body['newPassword'] ?? '');

            if (!password_verify($currentPass, $user['password_hash'])) {
                sendJson(['ok' => false, 'message' => 'Password lama tidak sesuai.'], 401);
            }
            if (strlen($newPass) < 8) {
                sendJson(['ok' => false, 'message' => 'Password baru minimal 8 karakter.'], 422);
            }

            $newHash = password_hash($newPass, PASSWORD_BCRYPT);
            $pdo->prepare('UPDATE users SET password_hash = :hash WHERE id = :id')
                ->execute(['hash' => $newHash, 'id' => $userId]);

            sendJson(['ok' => true, 'message' => 'Password berhasil diubah.']);
        }
        break;

    // =========================================================================
    // [API: SETTINGS] Pengaturan aplikasi, reset data & hapus akun
    // =========================================================================
    case 'settings':
        // [API: SETTINGS_ACTIONS] Aksi khusus clear_data dan delete_account
        if ($method === 'POST') {
            $subaction = (string) ($body['subaction'] ?? '');

            if ($subaction === 'clear_data') {
                $pdo->prepare('DELETE FROM transactions WHERE user_id = :uid')->execute(['uid' => $userId]);
                $pdo->prepare('DELETE FROM budgets WHERE user_id = :uid')->execute(['uid' => $userId]);
                $pdo->prepare('DELETE FROM goals WHERE user_id = :uid')->execute(['uid' => $userId]);
                $pdo->prepare('DELETE FROM notifications WHERE user_id = :uid')->execute(['uid' => $userId]);

                sendJson([
                    'ok'      => true,
                    'message' => 'Seluruh data transaksi, budget, dan goal telah dikosongkan.',
                    'data'    => getUserDataPayload($pdo, $userId),
                ]);
            }

            if ($subaction === 'delete_account') {
                $pdo->prepare('DELETE FROM users WHERE id = :id')->execute(['id' => $userId]);
                if (session_status() === PHP_SESSION_ACTIVE) {
                    $_SESSION = [];
                    session_destroy();
                }
                setcookie(REMEMBER_COOKIE_NAME, '', time() - 3600, '/');
                sendJson([
                    'ok'      => true,
                    'message' => 'Akun berhasil dihapus secara permanen.',
                ]);
            }
        }

        // [API: SETTINGS_SAVE] Simpan preferensi tema, mata uang, kategori/metode default & target bulanan
        if ($method === 'PUT' || $method === 'POST') {
            $theme = in_array($body['theme'] ?? 'system', ['light', 'dark', 'system'], true) ? $body['theme'] : 'system';
            $curr  = (string) ($body['currency'] ?? 'IDR');
            $dcat  = (string) ($body['defaultCategory'] ?? 'Food & Dining');
            $dpay  = (string) ($body['defaultPaymentMethod'] ?? 'Cash');
            $mit   = (float) ($body['monthlyIncomeTarget'] ?? 0);
            $mst   = (float) ($body['monthlySavingsTarget'] ?? 0);
            $ba    = isset($body['budgetAlerts']) ? (int) (bool) $body['budgetAlerts'] : 1;
            $wr    = isset($body['weeklyReport']) ? (int) (bool) $body['weeklyReport'] : 1;
            $njson = isset($body['notif']) && is_array($body['notif']) ? json_encode($body['notif']) : null;

            $pdo->prepare('
                INSERT INTO user_settings (
                    user_id, theme, currency, default_category, default_payment_method,
                    monthly_income_target, monthly_savings_target, budget_alerts, weekly_report, notif_json
                )
                VALUES (:uid, :theme, :curr, :dcat, :dpay, :mit, :mst, :ba, :wr, :njson)
                ON DUPLICATE KEY UPDATE
                    theme = VALUES(theme),
                    currency = VALUES(currency),
                    default_category = VALUES(default_category),
                    default_payment_method = VALUES(default_payment_method),
                    monthly_income_target = VALUES(monthly_income_target),
                    monthly_savings_target = VALUES(monthly_savings_target),
                    budget_alerts = VALUES(budget_alerts),
                    weekly_report = VALUES(weekly_report),
                    notif_json = COALESCE(VALUES(notif_json), notif_json)
            ')->execute([
                'uid'   => $userId,
                'theme' => $theme,
                'curr'  => $curr,
                'dcat'  => $dcat,
                'dpay'  => $dpay,
                'mit'   => $mit,
                'mst'   => $mst,
                'ba'    => $ba,
                'wr'    => $wr,
                'njson' => $njson,
            ]);

            sendJson([
                'ok'      => true,
                'message' => 'Pengaturan berhasil disimpan.',
                'data'    => getUserDataPayload($pdo, $userId),
            ]);
        }
        break;

    // [API: DEFAULT] Tangani parameter resource yang tidak dikenali
    default:
        sendJson(['ok' => false, 'message' => 'Resource API tidak dikenali: ' . $resource], 400);
}