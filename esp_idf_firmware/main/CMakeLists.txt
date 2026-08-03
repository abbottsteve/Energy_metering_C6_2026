idf_component_register(SRCS "main.c" "meter_task.c" "lorawan_task.c"
                       INCLUDE_DIRS "."
                       REQUIRES driver esp_timer freertos nvs_flash nvs modbus rak3172 cayennelpp nvs_utils
                       PRIV_REQUIRES)