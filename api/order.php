<?php
// Приймання замовлення: валідація, запис в oc_order (адмінка Замовлення),
// лист через Brevo, одноразовий токен сторінки успіху, WayForPay-редірект за потреби.

require __DIR__ . '/bootstrap.php';
require __DIR__ . '/db.php';
require __DIR__ . '/BrevoMailer.php';
require __DIR__ . '/W4P.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    hydro_json(['ok' => false, 'error' => 'POST only'], 405);
}

$input = hydro_input();
$items = $input['items'] ?? [];
$contact = $input['contact'] ?? [];
$delivery = $input['delivery'] ?? [];
$payment = trim((string)($input['payment'] ?? 'cod'));

$name = trim((string)($contact['name'] ?? ''));
$phone = trim((string)($contact['phone'] ?? ''));
$email = trim((string)($contact['email'] ?? ''));
$dMethod = trim((string)($delivery['method'] ?? ''));
$dCity = trim((string)($delivery['city'] ?? ''));
$dBranch = trim((string)($delivery['branch'] ?? ''));
$dType = in_array($delivery['type'] ?? 'branch', ['courier', 'pickup'], true) ? $delivery['type'] : 'branch';

// «замовлення отримає інша людина»: її дані їдуть у доставку, платник лишається замовником
$recipient = is_array($input['recipient'] ?? null) ? $input['recipient'] : [];
$rName = trim((string)($recipient['name'] ?? ''));
$rPhone = trim((string)($recipient['phone'] ?? ''));

// Телефони — до міжнародного вигляду (+380…): маска intl-tel-input вже шле повний номер,
// це запасна нормалізація для старих/ручних значень (0XXXXXXXXX, XXXXXXXXX, 380XXXXXXXXX).
function hydro_normalize_phone(string $phone): string
{
    $digits = preg_replace('/\D+/', '', $phone);
    if ($digits === '') {
        return '';
    }
    if (strlen($digits) === 10 && $digits[0] === '0') {
        $digits = '38' . $digits;
    } elseif (strlen($digits) === 9) {
        $digits = '380' . $digits;
    }
    return '+' . $digits;
}
$phone = hydro_normalize_phone($phone);
$rPhone = hydro_normalize_phone($rPhone);

if (!$items || !is_array($items)) {
    hydro_json(['ok' => false, 'error' => 'empty cart'], 422);
}
if ($name === '' || $phone === '' || $dCity === '' || $dBranch === '') {
    hydro_json(['ok' => false, 'error' => 'missing fields'], 422);
}
// згода з політикою та офертою — обовʼязкова, форма без неї не відправляє
$consent = $input['consent'] ?? null;
if ($consent !== true && $consent !== 1 && $consent !== '1') {
    hydro_json(['ok' => false, 'error' => 'consent required'], 422);
}
// пошта необовʼязкова (оформлення без реєстрації, як на autochemicals, 2026-12-08); якщо вписана — має бути коректною
if ($email !== '' && !filter_var($email, FILTER_VALIDATE_EMAIL)) {
    hydro_json(['ok' => false, 'error' => 'bad email'], 422);
}
if (mb_strlen($name) > 200 || mb_strlen($phone) > 50 || mb_strlen($email) > 200
    || mb_strlen($dCity) > 300 || mb_strlen($dBranch) > 300) {
    hydro_json(['ok' => false, 'error' => 'field too long'], 422);
}

// Місто й відділення/поштомат — лише обрані з підказок (як на autochemicals, 2026-12-10).
// Фронт шле ref із довідника (delivery.city_ref / delivery.branch_ref), тут він звіряється
// з довідником перевізника: НП — api.novaposhta.ua, Meest — publicapi.meest.com. Місто для
// Укрпошти й курʼєра — з довідника НП; відділення Укрпошти й адреса курʼєра — вручну.
// Збій API довідника (null) замовлення не блокує. Відповідь — {ok:false, error, errors:{поле}}.
function hydro_http_json(string $url, ?string $post = null): ?array
{
    $ch = curl_init($url);
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_TIMEOUT, 8);
    curl_setopt($ch, CURLOPT_CONNECTTIMEOUT, 4);
    if ($post !== null) {
        curl_setopt($ch, CURLOPT_POST, true);
        curl_setopt($ch, CURLOPT_POSTFIELDS, $post);
        curl_setopt($ch, CURLOPT_HTTPHEADER, ['Content-Type: application/json']);
    } else {
        curl_setopt($ch, CURLOPT_HTTPHEADER, ['Accept: application/json']);
    }
    $out = curl_exec($ch);
    $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    if ($out === false || $code !== 200) {
        return null;
    }
    $data = json_decode((string)$out, true);
    return is_array($data) ? $data : null;
}

// Повертає ['ok' => true] | ['ok' => false, 'field' => 'city'|'branch'] | null — довідник недоступний.
// $branchRef === null — відділення не перевіряємо (курʼєр, Укрпошта).
function hydro_verify_destination(string $source, string $cityRef, string $cityName, ?string $branchRef): ?array
{
    if ($source === 'meest') {
        if (!preg_match('/^[0-9a-z-]{8,64}$/i', $cityRef)) {
            return ['ok' => false, 'field' => 'city'];
        }
        $city = trim((string)preg_replace('/^(м\.|с\.|смт\.?)\s*/ui', '', explode(',', $cityName)[0]));
        if (mb_strlen($city) < 2) {
            return ['ok' => false, 'field' => 'city'];
        }
        $data = hydro_http_json('https://publicapi.meest.com/branches?' . http_build_query(['city' => $city, 'lang' => 'ua']));
        if ($data === null) {
            return null;
        }
        $cityOk = false;
        $branchOk = false;
        foreach ((array)($data['result'] ?? []) as $item) {
            if (trim((string)($item['city_id'] ?? '')) !== $cityRef) {
                continue;
            }
            $cityOk = true;
            if ($branchRef !== null && $branchRef !== '' && trim((string)($item['br_id'] ?? '')) === $branchRef) {
                $branchOk = true;
            }
        }
        if (!$cityOk) {
            return ['ok' => false, 'field' => 'city'];
        }
        if ($branchRef !== null && !$branchOk) {
            return ['ok' => false, 'field' => 'branch'];
        }
        return ['ok' => true];
    }

    $uuid = '/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i';
    if (!preg_match($uuid, $cityRef)) {
        return ['ok' => false, 'field' => 'city'];
    }
    $np = function (string $method, array $props) {
        return hydro_http_json('https://api.novaposhta.ua/v2.0/json/', json_encode([
            'apiKey'           => hydro_env('NP_API_KEY'),
            'modelName'        => 'Address',
            'calledMethod'     => $method,
            'methodProperties' => $props,
        ]));
    };
    $data = $np('getCities', ['Ref' => $cityRef]);
    if ($data === null || !isset($data['success'])) {
        return null;
    }
    if (empty($data['data'][0]['Description'])) {
        return ['ok' => false, 'field' => 'city'];
    }
    if ($branchRef === null) {
        return ['ok' => true];
    }
    if (!preg_match($uuid, $branchRef)) {
        return ['ok' => false, 'field' => 'branch'];
    }
    $data = $np('getWarehouses', ['CityRef' => $cityRef, 'Ref' => $branchRef, 'Language' => 'UA']);
    if ($data === null || !isset($data['success'])) {
        return null;
    }
    $wh = $data['data'][0] ?? null;
    if (!$wh || ($wh['Ref'] ?? '') !== $branchRef || ($wh['CityRef'] ?? $cityRef) !== $cityRef) {
        return ['ok' => false, 'field' => 'branch'];
    }
    return ['ok' => true];
}

if ($dMethod !== 'pickup' && $dType !== 'pickup') {
    $dCityRef = trim((string)($delivery['city_ref'] ?? ''));
    $dBranchRef = trim((string)($delivery['branch_ref'] ?? ''));
    $byDirectory = $dType === 'branch' && in_array($dMethod, ['np', 'meest'], true);
    $check = hydro_verify_destination($dMethod === 'meest' ? 'meest' : 'np', $dCityRef, $dCity, $byDirectory ? $dBranchRef : null);

    if (is_array($check) && empty($check['ok'])) {
        $texts = [
            'city'   => 'Оберіть населений пункт зі списку підказок',
            'pickup' => 'Оберіть відділення або поштомат зі списку підказок',
        ];
        $errors = [];
        if ($check['field'] === 'city') {
            $errors['city'] = $texts['city'];
            if ($byDirectory && $dBranchRef === '') {
                $errors['pickup'] = $texts['pickup'];
            }
        } else {
            $errors['pickup'] = $texts['pickup'];
        }
        hydro_json(['ok' => false, 'error' => reset($errors), 'errors' => $errors], 422);
    }
}

// Вхід необовʼязковий (2026-12-08): залогіненого привʼязуємо до замовлення за OC-сесією
// (движок db, кука OCSESSID), гість оформлює без входу й без реєстрації.
$customerId = 0;
$sessionId = preg_replace('/[^a-zA-Z0-9,\-]/', '', (string)($_COOKIE['OCSESSID'] ?? ''));
if ($sessionId !== '') {
    $db0 = hydro_db();
    $stmt = $db0->prepare("SELECT data FROM " . DB_PREFIX . "session WHERE session_id = ? AND expire > NOW()");
    $stmt->bind_param('s', $sessionId);
    $stmt->execute();
    $row = $stmt->get_result()->fetch_assoc();
    if ($row) {
        $sess = json_decode($row['data'], true) ?: [];
        $customerId = (int)($sess['customer_id'] ?? 0);
    }
}
// Гостю — ліміт від накрутки: 10 замовлень / 10 хв з IP і 5 / год на номер телефону
if (!$customerId) {
    $rlDir = hydro_storage_dir('ratelimit');
    $rlNow = time();
    $rlKeys = [
        'ip_' . sha1((string)($_SERVER['REMOTE_ADDR'] ?? '')) => [10, 600],
        'ph_' . sha1(preg_replace('/\D+/', '', $phone)) => [5, 3600],
    ];
    foreach ($rlKeys as $rlKey => [$rlMax, $rlWindow]) {
        $rlFile = $rlDir . '/' . $rlKey . '.json';
        $rlHits = is_file($rlFile) ? (json_decode((string)file_get_contents($rlFile), true) ?: []) : [];
        $rlHits = array_values(array_filter($rlHits, function ($t) use ($rlNow, $rlWindow) { return (int)$t > $rlNow - $rlWindow; }));
        if (count($rlHits) >= $rlMax) {
            hydro_json(['ok' => false, 'error' => 'too many orders'], 429);
        }
        $rlHits[] = $rlNow;
        file_put_contents($rlFile, json_encode($rlHits), LOCK_EX);
    }
}

// Спосіб оплати — тільки з увімкнених у налаштуваннях
$paymentMethods = hydro_payment_methods(2); // uk-ua
if (!isset($paymentMethods[$payment])) {
    hydro_json(['ok' => false, 'error' => 'bad payment method'], 422);
}
$paymentTitle = $paymentMethods[$payment];

// Ціни/назви/наявність — ТІЛЬКИ з БД (oc_product за model); з фронта лише id та кількість.
$db = hydro_db();
$lines = [];
$orderProducts = [];
$total = 0;
foreach ($items as $item) {
    $pid = (string)($item['id'] ?? '');
    $qty = (int)($item['qty'] ?? 0);
    if ($pid === '' || $qty < 1 || $qty > 100) {
        continue;
    }
    $stmt = $db->prepare("SELECT p.product_id, p.price, p.quantity, p.status, pd.name
        FROM " . DB_PREFIX . "product p
        JOIN " . DB_PREFIX . "product_description pd ON pd.product_id = p.product_id AND pd.language_id = 2
        WHERE p.model = ?");
    $stmt->bind_param('s', $pid);
    $stmt->execute();
    $p = $stmt->get_result()->fetch_assoc();
    if (!$p || !$p['status'] || $p['quantity'] <= 0) {
        continue;
    }
    $price = round((float)$p['price']);
    $sum = $price * $qty;
    $total += $sum;
    $lines[] = sprintf('- %s — %d шт x %s грн = %s грн', $p['name'], $qty, $price, $sum);
    // категорія (UA) — для items у GA4 purchase
    $catStmt = $db->prepare("SELECT cd.name FROM " . DB_PREFIX . "product_to_category ptc
        JOIN " . DB_PREFIX . "category_description cd ON cd.category_id = ptc.category_id AND cd.language_id = 2
        WHERE ptc.product_id = ? LIMIT 1");
    $catPid = (int)$p['product_id'];
    $catStmt->bind_param('i', $catPid);
    $catStmt->execute();
    $catRow = $catStmt->get_result()->fetch_assoc();
    $orderProducts[] = [
        'category'   => (string)($catRow['name'] ?? ''),
        'product_id' => (int)$p['product_id'],
        'name'       => $p['name'],
        'model'      => $pid,
        'quantity'   => $qty,
        'price'      => $price,
        'total'      => $sum,
    ];
}
if (!$orderProducts) {
    hydro_json(['ok' => false, 'error' => 'no valid items'], 422);
}

$orderRef = date('ymd') . '-' . strtoupper(substr(bin2hex(random_bytes(3)), 0, 5));
$methodLabels = ['np' => 'Нова пошта', 'ukrposhta' => 'Укрпошта', 'meest' => 'Meest', 'pickup' => 'Самовивіз'];
// самовивіз — окремий спосіб, перевізника в ньому нема
$shippingTitle = $dType === 'pickup'
    ? 'Самовивіз'
    : ($methodLabels[$dMethod] ?? $dMethod) . ($dType === 'courier' ? " (кур'єр)" : ' (відділення)');

// ===== oc_order: запис для вкладки "Замовлення" в адмінці =====
// wayforpay стартує зі статусу "Очікування" (1) до колбека; решта — з робочого статусу з налаштувань
// Картою: до підтвердження оплати замовлення лишається незавершеним
// (order_status_id = 0) і не потрапляє в список замовлень — статус ставить
// колбек WayForPay. Решта способів отримує робочий статус одразу.
$statusId = ($payment === 'wayforpay')
    ? 0
    : (int)(hydro_setting('payment_' . $payment . '_order_status_id') ?: 1);

$firstname = $name;
$lastname = '';
if (strpos($name, ' ') !== false) {
    [$firstname, $lastname] = explode(' ', $name, 2);
}

// у поля доставки пишемо отримувача, якщо він вказаний
$shipFirst = $firstname;
$shipLast = $lastname;

if ($rName !== '') {
    $shipFirst = $rName;
    $shipLast = '';

    if (strpos($rName, ' ') !== false) {
        [$shipFirst, $shipLast] = explode(' ', $rName, 2);
    }
}
$comment = ($rName !== '' ? "Отримувач: {$rName}" . ($rPhone !== '' ? ", тел. {$rPhone}" : '') . "\n" : '')
    . "Доставка: {$shippingTitle}\nМісто: {$dCity}\n"
    . ($dType === 'pickup' ? "Забирає самостійно: {$dBranch}" : ($dType === 'courier' ? "Адреса: {$dBranch}" : "Відділення: {$dBranch}"));

$stmt = $db->prepare("INSERT INTO " . DB_PREFIX . "order SET
    invoice_prefix = 'INV', store_id = 0, store_name = 'Hydrophob',
    store_url = 'https://hydrophob.net.ua/',
    customer_id = " . (int)$customerId . ", customer_group_id = 1,
    firstname = ?, lastname = ?, email = ?, telephone = ?, fax = '', custom_field = '',
    payment_firstname = ?, payment_lastname = ?, payment_company = '',
    payment_address_1 = ?, payment_address_2 = '', payment_city = ?, payment_postcode = '',
    payment_country = 'Україна', payment_country_id = 220, payment_zone = '', payment_zone_id = 0,
    payment_address_format = '', payment_custom_field = '', payment_method = ?, payment_code = ?,
    shipping_firstname = ?, shipping_lastname = ?, shipping_company = '',
    shipping_address_1 = ?, shipping_address_2 = '', shipping_city = ?, shipping_postcode = '',
    shipping_country = 'Україна', shipping_country_id = 220, shipping_zone = '', shipping_zone_id = 0,
    shipping_address_format = '', shipping_custom_field = '', shipping_method = ?, shipping_code = ?,
    comment = ?, total = ?, order_status_id = ?,
    affiliate_id = 0, commission = 0, marketing_id = 0, tracking = '',
    language_id = 2, currency_id = (SELECT currency_id FROM " . DB_PREFIX . "currency WHERE code = 'UAH' LIMIT 1),
    currency_code = 'UAH', currency_value = 1.0,
    ip = ?, forwarded_ip = '', user_agent = ?, accept_language = '',
    date_added = NOW(), date_modified = NOW()");
$ip = (string)($_SERVER['REMOTE_ADDR'] ?? '');
$ua = mb_substr((string)($_SERVER['HTTP_USER_AGENT'] ?? ''), 0, 255);
$dShipCode = 'hydro.' . $dMethod;
// гість без пошти: у замовлення прочерк «-» (як на інших сайтах групи), лист покупцю не шлеться
$emailDb = $email !== '' ? $email : '-';
$stmt->bind_param('sssssssssssssssssdiss',
    $firstname, $lastname, $emailDb, $phone,
    $firstname, $lastname, $dBranch, $dCity, $paymentTitle, $payment,
    $shipFirst, $shipLast, $dBranch, $dCity, $shippingTitle, $dShipCode,
    $comment, $total, $statusId, $ip, $ua);
$stmt->execute();
$ocOrderId = (int)$db->insert_id;

foreach ($orderProducts as $op) {
    $stmt = $db->prepare("INSERT INTO " . DB_PREFIX . "order_product
        SET order_id = ?, product_id = ?, name = ?, model = ?, quantity = ?, price = ?, total = ?, tax = 0, reward = 0");
    $stmt->bind_param('iissidd', $ocOrderId, $op['product_id'], $op['name'], $op['model'], $op['quantity'], $op['price'], $op['total']);
    $stmt->execute();
}
$db->query("INSERT INTO " . DB_PREFIX . "order_total (order_id, code, title, value, sort_order) VALUES
    ($ocOrderId, 'sub_total', 'Разом', $total, 1),
    ($ocOrderId, 'total', 'До сплати', $total, 9)");
if ($statusId > 0) {
    $db->query("INSERT INTO " . DB_PREFIX . "order_history (order_id, order_status_id, notify, comment, date_added)
        VALUES ($ocOrderId, $statusId, 0, 'Замовлення з лендінгу (№ {$orderRef})', NOW())");
}

// ===== одноразовий токен сторінки успіху =====
$token = bin2hex(random_bytes(24));
$orderFile = hydro_storage_dir('orders') . '/' . $token . '.json';
file_put_contents($orderFile, json_encode([
    'order_id' => $orderRef,
    'oc_order_id' => $ocOrderId,
    'used' => false,
    'total' => $total,
    'created_at' => date('c'),
    'name' => $name,
    'phone' => $phone,
    'email' => $email,
    'delivery' => ['method' => $dMethod, 'type' => $dType, 'city' => $dCity, 'branch' => $dBranch],
    'payment' => $payment,
    'payment_status' => $payment === 'wayforpay' ? 'pending' : 'n/a',
    'lines' => $lines,
    // позиції для GA4 purchase (сторінка успіху читає їх до відображення)
    'items' => array_map(function ($op) {
        return [
            'id'       => $op['model'],
            'name'     => $op['name'],
            'category' => $op['category'],
            'price'    => $op['price'],
            'quantity' => $op['quantity'],
        ];
    }, $orderProducts),
], JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT));

// ===== акаунт за email замовлення не створюємо (2026-12-08): реєстрація необовʼязкова, як на autochemicals =====

// ===== лист (Brevo; помилка пошти не блокує замовлення) =====
$body = "Нове замовлення №{$orderRef} (адмінка: #{$ocOrderId}) з hydrophob.net.ua\n\n"
    . "Товари:\n" . implode("\n", $lines) . "\n\n"
    . "Разом: {$total} грн\n\n"
    . "Покупець: {$name}\nТелефон: {$phone}\n"
    . ($rName !== '' ? "Отримувач: {$rName}" . ($rPhone !== '' ? ", тел. {$rPhone}" : '') . "\n" : '')
    . ($email !== '' ? "Email: {$email}\n" : '')
    . "\nДоставка: {$shippingTitle}\nМісто: {$dCity}\n"
    . ($dType === 'pickup' ? "Самовивіз зі складу: {$dBranch}\n" : ($dType === 'courier' ? "Адреса (кур'єр): {$dBranch}\n" : "Відділення: {$dBranch}\n"))
    . "\nОплата: {$paymentTitle}\n"
    . "\nЧас: " . date('d.m.Y H:i:s');

$apiKey = (string)hydro_setting('config_mail_parameter', '');
$fromEmail = (string)hydro_setting('config_email', 'owner@hydrophob.net.ua');
$fromName = (string)hydro_setting('config_name', 'Hydrophob');
$recipients = array_filter(array_map('trim', explode(',', hydro_env('ORDER_EMAIL_TO'))));
if (!$recipients) {
    $recipients = [$fromEmail];
}
// Лист клієнту — без службових деталей, тільки підтвердження і склад замовлення
$clientBody = "Вітаємо, {$name}!\n\n"
    . "Ваше замовлення №{$orderRef} успішно оформлено.\n\n"
    . "Товари:\n" . implode("\n", $lines) . "\n\n"
    . "Разом: {$total} грн\n\n"
    . "Доставка: {$shippingTitle}\nМісто: {$dCity}\n"
    . ($dType === 'pickup' ? "Самовивіз зі складу: {$dBranch}\n" : ($dType === 'courier' ? "Адреса (кур'єр): {$dBranch}\n" : "Відділення: {$dBranch}\n"))
    . "Оплата: {$paymentTitle}\n\n"
    . "Ми зв'яжемося з вами найближчим часом для підтвердження.\n\n"
    . "Дякуємо, що обрали Hydrophob!\nhttps://hydrophob.net.ua";

if ($apiKey !== '') {
    $mailer = new BrevoMailer($apiKey, $fromEmail, $fromName);
    foreach ($recipients as $to) {
        try {
            $mailer->send($to, "Hydrophob: замовлення №{$orderRef} на {$total} грн", $body);
        } catch (Throwable $e) {
            error_log('order ' . $orderRef . ' brevo error: ' . $e->getMessage());
        }
    }
    if ($email !== '' && !in_array($email, $recipients, true)) {
        try {
            $mailer->send($email, "Hydrophob: ваше замовлення №{$orderRef} оформлено", $clientBody);
        } catch (Throwable $e) {
            error_log('order ' . $orderRef . ' brevo client error: ' . $e->getMessage());
        }
    }
}

// ===== WayForPay: підписана форма покупки =====
if ($payment === 'wayforpay') {
    $secret = (string)hydro_setting('payment_wayforpay_secretkey', '');
    $merchant = (string)hydro_setting('payment_wayforpay_merchant', '');
    $host = (string)($_SERVER['HTTP_HOST'] ?? 'hydrophob.net.ua');

    $fields = [
        'merchantAccount'               => $merchant,
        'merchantAuthType'              => 'simpleSignature',
        'merchantDomainName'            => $host,
        'merchantTransactionSecureType' => 'AUTO',
        'orderReference'                => $orderRef . '#' . $ocOrderId,
        'orderDate'                     => time(),
        'amount'                        => $total,
        'currency'                      => 'UAH',
        'productName'                   => array_column($orderProducts, 'name'),
        'productPrice'                  => array_column($orderProducts, 'price'),
        'productCount'                  => array_column($orderProducts, 'quantity'),
        'clientFirstName'               => $firstname,
        'clientLastName'                => $lastname,
        'clientEmail'                   => $email,
        'clientPhone'                   => $phone,
        'language'                      => 'UA',
        'serviceUrl'                    => 'https://' . $host . '/api/wayforpay_callback.php',
        'returnUrl'                     => 'https://' . $host . '/success?token=' . $token,
    ];
    $w4p = new W4P($secret);
    $fields['merchantSignature'] = $w4p->getRequestSignature($fields);

    hydro_json(['ok' => true, 'token' => $token, 'order_id' => $orderRef,
        'pay' => ['url' => W4P::URL, 'fields' => $fields]]);
}

hydro_json(['ok' => true, 'token' => $token, 'order_id' => $orderRef]);
