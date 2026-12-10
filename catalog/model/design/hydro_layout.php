<?php
/**
 * Спільні дані партіалів лендінга (common/home/footer.twig), які потрібні на кожній сторінці:
 * головна, чекаут, юридичні сторінки, 404. Щоб не дублювати вибірку з налаштувань по контролерах.
 */
class ModelDesignHydroLayout extends Model {
	/** Змінні для футера: графік роботи (config_open, мультимовний) — ті самі дані, що в contacts__time. */
	public function footer() {
		$lang_id = (int)$this->config->get('config_language_id');

		$time = $this->pickLocalized($this->config->get('config_open'), $lang_id);

		if ($time === '') {
			// фолбек — data/strings.json -> contacts.time (як у модулі контактів)
			$file = DIR_APPLICATION . '../data/strings.json';
			$strings = is_file($file) ? (json_decode(file_get_contents($file), true) ?: array()) : array();
			$time = $this->legacyValue($strings['contacts']['time'] ?? array());
		}

		return array(
			'footer_time' => $time,
			'footer_group_title' => $this->legacyValue(array('UA' => 'Магазини групи', 'RU' => 'Магазины группы', 'EN' => 'Our stores')),
			'hydro_lang' => $this->session->data['language'] === 'ru-ru' ? 'RU' : ($this->session->data['language'] === 'en-gb' ? 'EN' : 'UA'),
			'footer_telegram' => $this->telegram(),
		);
	}

	/** Telegram магазину для плаваючої кнопки біля call-fab — те саме, що в контактах (config_hydro_telegram). */
	public function telegram() {
		$value = trim((string)$this->config->get('config_hydro_telegram'));

		return $value !== '' ? $value : 'https://t.me/Hydrophob1';
	}

	private function pickLocalized($values, $language_id) {
		if (is_array($values)) {
			if (isset($values[$language_id]) && $values[$language_id] !== '') {
				return (string)$values[$language_id];
			}
			foreach ($values as $value) {
				if ($value !== '') {
					return (string)$value;
				}
			}
			return '';
		}
		return ($values !== null) ? (string)$values : '';
	}

	private function legacyValue($values) {
		if (!is_array($values)) {
			return (string)$values;
		}
		$code = $this->session->data['language'] ?? 'uk-ua';
		$key = $code === 'ru-ru' ? 'RU' : ($code === 'en-gb' ? 'EN' : 'UA');
		return (string)($values[$key] ?? ($values['UA'] ?? ''));
	}
}
