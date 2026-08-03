#include <stdint.h>
#include <string.h>
#include "cayennelpp.h"

static inline void append_byte(uint8_t *buf, size_t *pos, uint8_t val) {
    if (*pos < 255) buf[(*pos)++] = val;
}

static inline void append_uint16(uint8_t *buf, size_t *pos, uint16_t val) {
    append_byte(buf, pos, val >> 8);
    append_byte(buf, pos, val & 0xFF);
}

static inline void append_uint24(uint8_t *buf, size_t *pos, uint32_t val) {
    append_byte(buf, pos, val >> 16);
    append_byte(buf, pos, (val >> 8) & 0xFF);
    append_byte(buf, pos, val & 0xFF);
}

static inline void append_int16(uint8_t *buf, size_t *pos, int16_t val) {
    append_uint16(buf, pos, (uint16_t)val);
}

static inline void append_int24(uint8_t *buf, size_t *pos, int32_t val) {
    append_uint24(buf, pos, (uint32_t)val);
}

size_t cayennelpp_encode(uint8_t *buf, size_t max_len, const meter_data_t *data)
{
    size_t pos = 0;
    
    if (!data || !data->valid) return 0;

    // Channel 1: Frequency (0.01 Hz) - type 0x03 (Analog Input)
    if (pos + 4 <= max_len) {
        append_byte(buf, &pos, 1);      // Channel 1
        append_byte(buf, &pos, 0x03);   // Analog Input
        int16_t freq = (int16_t)(data->frequency * 100);
        append_int16(buf, &pos, freq);
    }

    // Channel 2: Voltage (0.1 V) - type 0x02 (Voltage)
    if (pos + 4 <= max_len) {
        append_byte(buf, &pos, 2);
        append_byte(buf, &pos, 0x02);
        int16_t volt = (int16_t)(data->voltage * 10);
        append_int16(buf, &pos, volt);
    }

    // Channel 3: Current (0.001 A) - type 0x03 (Current)
    if (pos + 4 <= max_len) {
        append_byte(buf, &pos, 3);
        append_byte(buf, &pos, 0x03);
        int16_t curr = (int16_t)(data->current * 1000);
        append_int16(buf, &pos, curr);
    }

    // Channel 4: Active Power (0.001 kW) - type 0x0E (Power)
    if (pos + 4 <= max_len) {
        append_byte(buf, &pos, 4);
        append_byte(buf, &pos, 0x0E);
        int16_t pw = (int16_t)(data->active_power * 1000);
        append_int16(buf, &pos, pw);
    }

    // Channel 5: Reactive Power (0.001 kVAr)
    if (pos + 4 <= max_len) {
        append_byte(buf, &pos, 5);
        append_byte(buf, &pos, 0x0E);
        int16_t q = (int16_t)(data->reactive_power * 1000);
        append_int16(buf, &pos, q);
    }

    // Channel 6: Apparent Power (0.001 kVA)
    if (pos + 4 <= max_len) {
        append_byte(buf, &pos, 6);
        append_byte(buf, &pos, 0x0E);
        int16_t s = (int16_t)(data->apparent_power * 1000);
        append_int16(buf, &pos, s);
    }

    // Channel 7: Power Factor (0.001)
    if (pos + 4 <= max_len) {
        append_byte(buf, &pos, 7);
        append_byte(buf, &pos, 0x03);
        int16_t pf = (int16_t)(data->power_factor * 1000);
        append_int16(buf, &pos, pf);
    }

    // Channel 8: Energy (0.01 kWh) - type 0x0D (Energy)
    if (pos + 5 <= max_len) {
        append_byte(buf, &pos, 8);
        append_byte(buf, &pos, 0x0D);
        uint32_t energy = (uint32_t)(data->energy * 100);
        append_uint24(buf, &pos, energy);
    }

    // Channel 9: Failed registers count
    if (pos + 4 <= max_len) {
        append_byte(buf, &pos, 9);
        append_byte(buf, &pos, 0x02);  // Digital Input
        append_uint16(buf, &pos, data->failed_registers);
    }

    return pos;
}