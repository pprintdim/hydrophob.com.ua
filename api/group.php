<?php
/**
 * Спільна база клієнтів групи (stores.crm) для api-шару лендінга.
 *
 * Лендінг оформлює замовлення власним скриптом, поза OpenCart-реєстром, тому
 * повноцінний system/library/group.php тут не підходить — це його зріз на два
 * дії, яких лендінгу достатньо: привʼязати покупця до спільного профілю і
 * штовхнути туди плашку замовлення разом зі складом.
 *
 * Усі виклики «мʼякі»: CRM недоступна — повертаємо false, оформлення
 * замовлення від цього не страждає.
 *
 * Налаштування — ті самі константи в config.php, що й у решти магазинів:
 *   GROUP_API_URL, GROUP_API_TOKEN, GROUP_API_INSECURE
 */

function hydro_group_enabled(): bool
{
    return defined('GROUP_API_URL') && GROUP_API_URL !== ''
        && defined('GROUP_API_TOKEN') && GROUP_API_TOKEN !== ''
        && function_exists('curl_init');
}

/** @return array|false Тіло відповіді CRM або false, якщо не вийшло. */
function hydro_group_request(string $method, string $path, array $body = array())
{
    if (!hydro_group_enabled()) {
        return false;
    }

    $ch = curl_init(rtrim((string)GROUP_API_URL, '/') . $path);

    $headers = array('Accept: application/json', 'Authorization: Bearer ' . GROUP_API_TOKEN);

    if ($method !== 'GET') {
        $headers[] = 'Content-Type: application/json';
        curl_setopt($ch, CURLOPT_CUSTOMREQUEST, $method);
        curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($body, JSON_UNESCAPED_UNICODE));
    }

    $insecure = defined('GROUP_API_INSECURE') && GROUP_API_INSECURE;

    curl_setopt_array($ch, array(
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_HTTPHEADER     => $headers,
        CURLOPT_CONNECTTIMEOUT => 2,
        CURLOPT_TIMEOUT        => 4,
        CURLOPT_SSL_VERIFYPEER => !$insecure,
        CURLOPT_SSL_VERIFYHOST => $insecure ? 0 : 2,
    ));

    $raw = curl_exec($ch);
    $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);

    curl_close($ch);

    if ($raw === false || $code < 200 || $code >= 300) {
        return false;
    }

    $json = json_decode($raw, true);

    return is_array($json) ? $json : false;
}

/**
 * Привʼязати покупця лендінга до спільного профілю групи.
 *
 * @return array|false Профіль (імʼя, телефон, адреси з інших магазинів).
 */
function hydro_group_link(int $customerId, array $customer)
{
    if ($customerId < 1) {
        return false;
    }

    $result = hydro_group_request('POST', '/link', array(
        'customer_id'   => $customerId,
        'email'         => (string)($customer['email'] ?? ''),
        'telephone'     => (string)($customer['telephone'] ?? ''),
        'firstname'     => (string)($customer['firstname'] ?? ''),
        'lastname'      => (string)($customer['lastname'] ?? ''),
        'registered_at' => (string)($customer['date_added'] ?? ''),
        'last_login_at' => date('Y-m-d H:i:s'),
        'consent'       => true,
    ));

    return (is_array($result) && !empty($result['data'])) ? $result['data'] : false;
}

/**
 * Плашка замовлення зі складом — щоб картка розгорталась і в кабінетах
 * сусідніх магазинів.
 */
function hydro_group_push_order(mysqli $db, int $orderId, int $orderStatusId): bool
{
    if (!hydro_group_enabled() || $orderId < 1) {
        return false;
    }

    $stmt = $db->prepare("SELECT o.order_id, o.customer_id, o.firstname, o.lastname, o.email, o.telephone,
            o.total, o.currency_code, o.currency_value, o.date_added, os.name AS status_name
        FROM " . DB_PREFIX . "order o
        LEFT JOIN " . DB_PREFIX . "order_status os ON (os.order_status_id = ? AND os.language_id = o.language_id)
        WHERE o.order_id = ?");
    $stmt->bind_param('ii', $orderStatusId, $orderId);
    $stmt->execute();
    $order = $stmt->get_result()->fetch_assoc();

    if (!$order) {
        return false;
    }

    $total = (float)$order['total'];
    $currency = (string)$order['currency_code'];
    $rate = 1;

    // у базі суми у валюті магазину; замовлення в іншій валюті перераховуємо
    // за курсом, зафіксованим у самому замовленні
    if ($currency !== '' && (float)$order['currency_value'] > 0 && $currency !== hydro_group_base_currency()) {
        $rate = (float)$order['currency_value'];
        $total = $total * $rate;
    } else {
        $currency = hydro_group_base_currency();
    }

    $items = array();
    $itemsCount = 0;

    $host = $_SERVER['HTTP_HOST'] ?? 'hydrophob.com.ua';

    $stmt = $db->prepare("SELECT op.name, op.model, op.quantity, op.total, p.image
        FROM " . DB_PREFIX . "order_product op
        LEFT JOIN " . DB_PREFIX . "product p ON (p.product_id = op.product_id)
        WHERE op.order_id = ? ORDER BY op.order_product_id LIMIT 200");
    $stmt->bind_param('i', $orderId);
    $stmt->execute();
    $products = $stmt->get_result();

    while ($product = $products->fetch_assoc()) {
        $itemsCount += (int)$product['quantity'];

        // головна картинка товару — абсолютним URL, щоб сусідній магазин
        // показав її у своєму кабінеті
        $image = trim((string)($product['image'] ?? ''));
        $imageUrl = ($image !== '' && is_file(HYDRO_ROOT . '/image/' . $image))
            ? 'https://' . $host . '/image/' . $image
            : '';

        // `total` у order_product — уже сума рядка, тож множимо лише на курс
        $items[] = array(
            'name'     => (string)$product['name'],
            'model'    => (string)$product['model'],
            'quantity' => (int)$product['quantity'],
            'total'    => round((float)$product['total'] * $rate, 2),
            'image'    => $imageUrl,
        );
    }

    $result = hydro_group_request('POST', '/orders', array(
        'order_id'        => $orderId,
        'customer_id'     => (int)$order['customer_id'],
        'email'           => (string)$order['email'],
        'telephone'       => (string)$order['telephone'],
        'firstname'       => (string)$order['firstname'],
        'lastname'        => (string)$order['lastname'],
        'date_added'      => (string)$order['date_added'],
        'total'           => round($total, 2),
        'currency'        => $currency ?: 'UAH',
        'order_status_id' => $orderStatusId,
        'status_name'     => (string)($order['status_name'] ?? ''),
        'items_count'     => $itemsCount,
        'order_url'       => 'https://' . $host . '/',
        'items'           => $items,
    ));

    return (bool)$result;
}

function hydro_group_base_currency(): string
{
    $value = function_exists('hydro_setting') ? hydro_setting('config_currency') : null;

    return is_string($value) && $value !== '' ? $value : 'UAH';
}
