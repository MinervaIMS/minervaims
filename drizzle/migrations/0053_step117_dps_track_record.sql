-- =====================================================================
-- STEP 117: THE DIVERSIFIED PASSIVE SELECTION FUND'S TRACK RECORD.
-- ---------------------------------------------------------------------
-- The fund is closed. Its monthly returns are rebuilt from the reports the
-- Society published about it (the archive, fund "dps"), so its page, the
-- Track Record page and the data files show its record like the other
-- funds': every figure is computed from these months by
-- public.fund_track_record, as for every fund.
--
-- WHERE THE MONTHS COME FROM. Each semi-annual report from December 2021
-- to December 2025 charts the portfolio's value on every trading day of
-- its period. The charts are drawn as vector lines in the PDFs, so each
-- day's value was read from them exactly, scaled by the chart's own axis,
-- and checked against the start and end values the report states (within
-- 0.08% for every report). The periods were chained into one daily
-- series (where two reports overlap, the newer portfolio counts from the
-- day it starts) and each month's return taken from the month-end values.
-- April 2021 runs from the 2nd, the first day tracked; November 2025 ends
-- on the 25th, the last.
--
-- WHAT IS NOT HERE. The fund was launched in April 2020, but no report
-- tracks its value before 2 April 2021: the April 2020 report presents
-- the launch allocation, the December 2020 report charts the returns its
-- new allocation would have had since February 2020 (a back-test), and
-- the file published as the May 2021 report is a second copy of the
-- December 2020 one. The record therefore starts on 2 April 2021, and
-- the method says so on the fund's page.
--
-- Fund returns, no personal data. Adds rows only where there are none
-- (a year or a profile already typed in the workspace is kept as it is).
-- Safe to run twice.
-- =====================================================================

INSERT INTO public.fund_performance_years (fund, year, months) VALUES
  ('dps', 2021, '["", "", "", "+3.07%", "+0.76%", "+1.71%", "+0.29%", "+1.67%", "-1.57%", "+3.14%", "-0.41%", "+2.36%"]'::jsonb),
  ('dps', 2022, '["-1.76%", "+0.09%", "+3.43%", "-1.10%", "+0.80%", "-4.75%", "+4.53%", "-0.50%", "-5.33%", "+3.46%", "+3.23%", "-4.06%"]'::jsonb),
  ('dps', 2023, '["+2.86%", "-1.06%", "-1.74%", "-0.60%", "+0.24%", "+0.11%", "+0.95%", "-2.26%", "-1.13%", "-3.28%", "+1.46%", "+4.25%"]'::jsonb),
  ('dps', 2024, '["+0.43%", "+0.92%", "+2.54%", "-1.94%", "-0.40%", "+0.74%", "-0.01%", "-0.71%", "+3.41%", "+0.53%", "+2.09%", "-1.34%"]'::jsonb),
  ('dps', 2025, '["+2.64%", "+1.61%", "-3.58%", "-6.30%", "+1.98%", "-0.06%", "+2.12%", "+0.39%", "+1.49%", "+3.61%", "-0.50%", ""]'::jsonb)
ON CONFLICT (fund, year) DO NOTHING;

INSERT INTO public.fund_profiles (fund, inception_date, end_date, closing_reason, rebalancing_policy, methodology) VALUES
  ('dps', DATE '2021-04-02', DATE '2025-11-25', '',
   'Reallocated every six months, with each semi-annual report, and adjusted in between when markets called for it (March and October 2025).',
   'A portfolio of exchange-traded funds chosen by the Portfolio Management team and diversified across equities, fixed income and commodities, geographies and sectors in line with the team''s macroeconomic outlook, each ETF chosen for how closely it tracks its index, its costs and its liquidity. The portfolio buys and holds the ETF shares at the weights set at each reallocation, valued in EUR. The fund was launched in April 2020; its reports track its value from 2 April 2021, so this record, and every figure computed from it, starts on that date and ends on 25 November 2025, the last value tracked. Monthly returns are read from the daily portfolio values the semi-annual reports chart; where two reports overlap, the newer portfolio counts from the day it starts.')
ON CONFLICT (fund) DO NOTHING;
