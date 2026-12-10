<?php
class ControllerErrorNotFound extends Controller {
    public function index() {
        $this->load->language('error/not_found');
        $this->load->model('design/hydro_menu');
        $this->load->model('design/hydro_layout');
        $data = $this->model_design_hydro_layout->footer();
        $code = $this->session->data['language'] ?? 'uk-ua';
        $data['html_lang'] = $code === 'ru-ru' ? 'ru' : ($code === 'en-gb' ? 'en' : 'uk');
        $data['heading_title'] = $this->language->get('heading_title');
        $data['text_error'] = $this->language->get('text_error');
        $data['button_continue'] = $this->language->get('button_continue');
        $data['home'] = $this->url->link('common/home');
        $data['menu_header'] = $this->model_design_hydro_menu->getMenu('header', false);
        $data['menu_footer_info'] = $this->model_design_hydro_menu->getMenu('footer_info', false);
        $data['menu_footer_products'] = $this->model_design_hydro_menu->getMenu('footer_products', false);
        $data['header'] = $this->load->view('common/home/header', $data);
        $data['footer'] = $this->load->view('common/home/footer', $data);
        $data['asset_version'] = (string)max(1, (int)@filemtime(DIR_APPLICATION . '../catalog/view/theme/default/stylesheet/hydrophob.css'), (int)@filemtime(DIR_APPLICATION . '../catalog/view/theme/default/javascript/hydrophob.js'), (int)@filemtime(DIR_APPLICATION . '../catalog/view/theme/default/javascript/hydrophob-checkout.js'));
        $this->response->addHeader($this->request->server['SERVER_PROTOCOL'] . ' 404 Not Found');
        $this->response->addHeader('X-Robots-Tag: noindex, follow');
        $this->response->setOutput($this->load->view('error/not_found', $data));
    }
}
