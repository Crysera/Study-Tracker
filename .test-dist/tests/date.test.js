"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = __importDefault(require("node:test"));
const date_1 = require("../src/shared/date/date");
(0, node_test_1.default)("toLocalDateKey builds YYYY-MM-DD from local calendar fields", () => {
    const localLateNight = new Date(2026, 10, 25, 23, 55, 0, 0);
    strict_1.default.equal((0, date_1.toLocalDateKey)(localLateNight), "2026-11-25");
    const localEarlyMorning = new Date(2026, 0, 5, 0, 5, 0, 0);
    strict_1.default.equal((0, date_1.toLocalDateKey)(localEarlyMorning), "2026-01-05");
});
(0, node_test_1.default)("formatDurationHMS formats milliseconds as HH:MM:SS", () => {
    strict_1.default.equal((0, date_1.formatDurationHMS)(-500), "00:00:00");
    strict_1.default.equal((0, date_1.formatDurationHMS)(0), "00:00:00");
    strict_1.default.equal((0, date_1.formatDurationHMS)(999), "00:00:00");
    strict_1.default.equal((0, date_1.formatDurationHMS)(61_000), "00:01:01");
    strict_1.default.equal((0, date_1.formatDurationHMS)(3_661_500), "01:01:01");
});
(0, node_test_1.default)("formatDurationSummary formats zero, seconds, and hours/minutes", () => {
    strict_1.default.equal((0, date_1.formatDurationSummary)(0), "0h 00m");
    strict_1.default.equal((0, date_1.formatDurationSummary)(42_000), "42s");
    strict_1.default.equal((0, date_1.formatDurationSummary)(3_900_000), "1h 05m");
});
(0, node_test_1.default)("splitIntervalByLocalDate splits intervals across local midnight", () => {
    const start = new Date(2026, 10, 25, 23, 40, 0, 0).getTime();
    const end = new Date(2026, 10, 26, 0, 25, 0, 0).getTime();
    const slices = (0, date_1.splitIntervalByLocalDate)(start, end);
    strict_1.default.deepEqual(slices, [
        { dateKey: "2026-11-25", durationMs: 20 * 60_000 },
        { dateKey: "2026-11-26", durationMs: 25 * 60_000 },
    ]);
});
(0, node_test_1.default)("splitIntervalByLocalDate handles multi-day spans and empty intervals", () => {
    strict_1.default.deepEqual((0, date_1.splitIntervalByLocalDate)(1000, 1000), []);
    strict_1.default.deepEqual((0, date_1.splitIntervalByLocalDate)(2000, 1000), []);
    const day1Start = new Date(2026, 10, 24, 23, 0, 0, 0).getTime();
    const day3End = new Date(2026, 10, 26, 1, 0, 0, 0).getTime();
    const slices = (0, date_1.splitIntervalByLocalDate)(day1Start, day3End);
    strict_1.default.equal(slices.length, 3);
    strict_1.default.equal(slices[0].dateKey, "2026-11-24");
    strict_1.default.equal(slices[0].durationMs, 60 * 60_000);
    strict_1.default.equal(slices[1].dateKey, "2026-11-25");
    strict_1.default.equal(slices[2].dateKey, "2026-11-26");
    strict_1.default.equal(slices[2].durationMs, 60 * 60_000);
});
