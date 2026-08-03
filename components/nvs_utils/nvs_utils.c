#include <string.h>
#include "esp_err.h"
#include "nvs.h"
#include "nvs_flash.h"
#include "nvs_utils.h"

static const char *NVS_NAMESPACE = "lorawan";
static const char *NVS_KEY_JOINED = "joined";

esp_err_t nvs_init(void)
{
    esp_err_t err = nvs_flash_init();
    if (err == ESP_ERR_NVS_NO_FREE_PAGES || err == ESP_ERR_NVS_NEW_VERSION_FOUND) {
        ESP_ERROR_CHECK(nvs_flash_erase());
        err = nvs_flash_init();
    }
    return err;
}

esp_err_t nvs_save_joined(bool joined)
{
    nvs_handle_t handle;
    esp_err_t err = nvs_open(NVS_NAMESPACE, NVS_READWRITE, &handle);
    if (err != ESP_OK) return err;
    
    err = nvs_set_u8(handle, NVS_KEY_JOINED, joined ? 1 : 0);
    if (err == ESP_OK) {
        err = nvs_commit(handle);
    }
    nvs_close(handle);
    return err;
}

esp_err_t nvs_load_joined(bool *joined)
{
    nvs_handle_t handle;
    esp_err_t err = nvs_open(NVS_NAMESPACE, NVS_READONLY, &handle);
    if (err != ESP_OK) {
        *joined = false;
        return err;
    }
    
    uint8_t val = 0;
    err = nvs_get_u8(handle, NVS_KEY_JOINED, &val);
    nvs_close(handle);
    
    if (err == ESP_OK) {
        *joined = (val != 0);
    } else {
        *joined = false;
    }
    return err;
}