#include <stdio.h>
#include <string.h>
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "esp_system.h"
#include "esp_log.h"
#include "esp_err.h"
#include "nvs_flash.h"
#include "driver/gpio.h"
#include "common.h"
#include "meter_task.h"
#include "lorawan_task.h"

static const char *TAG = "MAIN";

QueueHandle_t meter_queue = NULL;
QueueHandle_t lorawan_tx_queue = NULL;
TaskHandle_t meter_task_handle = NULL;
TaskHandle_t lorawan_task_handle = NULL;
SemaphoreHandle_t nvs_mutex = NULL;

static void init_queues(void)
{
    meter_queue = xQueueCreate(2, sizeof(meter_data_t));
    lorawan_tx_queue = xQueueCreate(4, sizeof(lorawan_tx_t));
    nvs_mutex = xSemaphoreCreateMutex();
    
    configASSERT(meter_queue);
    configASSERT(lorawan_tx_queue);
    configASSERT(nvs_mutex);
}

static void init_gpio(void)
{
    gpio_config_t io_conf = {
        .pin_bit_mask = (1ULL << CONFIG_RELAY_PIN),
        .mode = GPIO_MODE_OUTPUT,
        .pull_up_en = GPIO_PULLUP_DISABLE,
        .pull_down_en = GPIO_PULLDOWN_DISABLE,
        .intr_type = GPIO_INTR_DISABLE,
    };
    gpio_config(&io_conf);
    gpio_set_level(CONFIG_RELAY_PIN, 1);
}

void app_main(void)
{
    ESP_LOGI(TAG, "Energy Metering Firmware Starting (ESP-IDF)");

    esp_err_t ret = nvs_flash_init();
    if (ret == ESP_ERR_NVS_NO_FREE_PAGES || ret == ESP_ERR_NVS_NEW_VERSION_FOUND) {
        ESP_ERROR_CHECK(nvs_flash_erase());
        ret = nvs_flash_init();
    }
    ESP_ERROR_CHECK(ret);

    init_gpio();
    init_queues();
    ESP_ERROR_CHECK(nvs_init());

    xTaskCreate(meter_task, "meter_task", METER_TASK_STACK_SIZE, NULL, METER_TASK_PRIORITY, &meter_task_handle);
    xTaskCreate(lorawan_task, "lorawan_task", LORAWAN_TASK_STACK_SIZE, NULL, LORAWAN_TASK_PRIORITY, &lorawan_task_handle);

    ESP_LOGI(TAG, "Tasks created, entering main loop");

    while (1) {
        vTaskDelay(pdMS_TO_TICKS(10000));
        ESP_LOGI(TAG, "System running - free heap: %lu", esp_get_free_heap_size());
    }
}