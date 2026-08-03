#pragma once

#include <stdbool.h>
#include "esp_err.h"

esp_err_t nvs_init(void);
esp_err_t nvs_save_joined(bool joined);
esp_err_t nvs_load_joined(bool *joined);