# NFOPD snow-constant refit vs SNOTEL

Generated 2026-12-16T19:56:51.110Z by refit.mjs. Models: gfs_seamless, ecmwf_ifs025, ncep_nbm_conus (pooled). Observed = SNOTEL snow-depth gain.

Current: 0.75 x K, cap 10, wet bulb 31-34 F. Grid: mult 0.6-1 by 0.05, cap 8-14, all-snow 30-32, none 33-35 (0.5 F steps); 1575 combos.
Objective J = snow-day MAE / current + storm-total MAE / current (lower is better; current = 2.00).

## Stations

| triplet | name | area | elev ft | fold |
|---|---|---|---|---|
| 518:CA:SNTL | Heavenly Valley | Heavenly | 8540 | A |
| 541:CA:SNTL | Independence Lake | Palisades/Northstar (Independence Lk) | 8340 | B |
| 415:CO:SNTL | Copper Mountain | Copper | 10500 | A |
| 602:CO:SNTL | Loveland Basin | Loveland | 11410 | B |
| 737:CO:SNTL | Schofield Pass | Crested Butte (Schofield) | 10640 | A |
| 825:CO:SNTL | Tower | Steamboat (Tower) | 10610 | B |
| 842:CO:SNTL | Vail Mountain | Vail | 10290 | A |
| 874:CO:SNTL | Wolf Creek Summit | Wolf Creek | 10930 | B |
| 370:ID:SNTL | Brundage Reservoir | Brundage | 6280 | A |
| 490:ID:SNTL | Galena Summit | Sun Valley (Galena Summit) | 8790 | B |
| 738:ID:SNTL | Schweitzer Basin | Schweitzer | 6090 | A |
| 978:ID:SNTL | Bogus Basin | Bogus Basin | 6370 | B |
| 365:MT:SNTL | Brackett Creek | Bridger Bowl | 7370 | A |
| 482:MT:SNTL | Flattop Mtn. | Whitefish (Flattop) | 6280 | B |
| 590:MT:SNTL | Lone Mountain | Big Sky | 8820 | A |
| 652:NV:SNTL | Mt Rose Ski Area | Mt Rose | 8810 | B |
| 526:OR:SNTL | Hogg Pass | Hoodoo (Hogg Pass) | 4800 | A |
| 651:OR:SNTL | Mt Hood Test Site | Mt Hood Meadows/Timberline | 5380 | B |
| 332:UT:SNTL | Ben Lomond Peak | Snowbasin/Powder Mtn (Ben Lomond) | 7690 | A |
| 366:UT:SNTL | Brighton | Brighton | 8790 | B |
| 766:UT:SNTL | Snowbird | Snowbird | 9170 | A |
| 814:UT:SNTL | Thaynes Canyon | Park City (Thaynes) | 9260 | B |
| 672:WA:SNTL | Olallie Meadows | Snoqualmie (Olallie) | 4010 | A |
| 679:WA:SNTL | Paradise | Crystal/Paradise | 5150 | B |
| 791:WA:SNTL | Stevens Pass | Stevens Pass | 3940 | A |
| 1082:WY:SNTL | Grand Targhee | Grand Targhee | 9260 | B |
| 689:WY:SNTL | Phillips Bench | Jackson Hole | 8170 | A |
| 822:WY:SNTL | Togwotee Pass | Togwotee Pass | 9590 | B |

## Timing check

Correlation of model daily liquid (each model) with SNOTEL water gain labelled D+k, where the gain labelled D is value[D] - value[D-1]. k = 0 is the corrected reading, k = +1 the old one. Also depth gain vs model snow at the current constants.

| model | k=-1 | k=0 | k=+1 | k=+2 | depth k=0 | depth k=+1 (old) |
|---|---|---|---|---|---|---|
| gfs | 0.344 | 0.863 | 0.333 | 0.134 | 0.765 | 0.131 |
| ecmwf | 0.344 | 0.850 | 0.324 | 0.135 | 0.766 | 0.150 |
| nbm | 0.395 | 0.896 | 0.349 | 0.140 | 0.816 | 0.133 |

## Current vs best fit (all stations)

MAE = mean abs error on snow days (obs >= 1"), inches; bias = sum(model-obs)/sum(obs) on snow days (biased low by construction: conditioned on observed snow); all-day = over every day with a valid reading (the fair bias measure); storm = padded storm totals.

| window | alignment | snow days | storms | params | J | snow-day MAE | bias | all-day MAE | all-day bias | storm MAE | storm bias |
|---|---|---|---|---|---|---|---|---|---|---|---|
| orig | corrected | 675 | 360 | CURRENT 0.75 x K, cap 10, wet bulb 31-34 F | 2.000 | 1.69 | -24% | 0.38 | -6% | 2.29 | -15% |
| orig | corrected | 675 | 360 | best 0.75 x K, cap 10, wet bulb 31-35 F | 1.988 | 1.68 | -22% | 0.38 | -3% | 2.28 | -13% |
| orig | old (1 day early) | 687 | 366 | CURRENT 0.75 x K, cap 10, wet bulb 31-34 F | 2.000 | 2.90 | -69% | 0.82 | -8% | 2.48 | -19% |
| orig | old (1 day early) | 687 | 366 | best 0.7 x K, cap 10, wet bulb 31.5-35 F | 1.991 | 2.87 | -69% | 0.82 | -8% | 2.49 | -19% |
| full | corrected | 1299 | 618 | CURRENT 0.75 x K, cap 10, wet bulb 31-34 F | 2.000 | 1.73 | -23% | 0.46 | -7% | 2.64 | -13% |
| full | corrected | 1299 | 618 | best 0.65 x K, cap 14, wet bulb 30.5-35 F | 1.944 | 1.70 | -27% | 0.45 | -11% | 2.54 | -17% |
| full | old (1 day early) | 1299 | 618 | CURRENT 0.75 x K, cap 10, wet bulb 31-34 F | 2.000 | 2.95 | -69% | 0.99 | -12% | 2.84 | -19% |
| full | old (1 day early) | 1299 | 618 | best 0.65 x K, cap 14, wet bulb 30.5-35 F | 1.951 | 2.90 | -70% | 0.96 | -16% | 2.74 | -23% |
| late | corrected | 624 | 267 | CURRENT 0.75 x K, cap 10, wet bulb 31-34 F | 2.000 | 1.77 | -23% | 0.84 | -8% | 3.03 | -12% |
| late | corrected | 624 | 267 | best 0.65 x K, cap 14, wet bulb 30-35 F | 1.863 | 1.70 | -25% | 0.81 | -11% | 2.73 | -14% |
| late | old (1 day early) | 606 | 261 | CURRENT 0.75 x K, cap 10, wet bulb 31-34 F | 2.000 | 3.02 | -68% | 1.82 | -15% | 3.30 | -20% |
| late | old (1 day early) | 606 | 261 | best 0.65 x K, cap 14, wet bulb 30-35 F | 1.892 | 2.94 | -70% | 1.78 | -19% | 3.03 | -23% |

## Top 10 (full window, corrected, all stations)

| params | J | snow-day MAE | bias | storm MAE | storm bias |
|---|---|---|---|---|---|
| 0.65 x K, cap 14, wet bulb 30.5-35 F | 1.944 | 1.70 | -27% | 2.54 | -17% |
| 0.65 x K, cap 14, wet bulb 31-35 F | 1.944 | 1.70 | -26% | 2.54 | -16% |
| 0.65 x K, cap 14, wet bulb 31-34.5 F | 1.946 | 1.70 | -27% | 2.54 | -17% |
| 0.65 x K, cap 14, wet bulb 30-35 F | 1.947 | 1.70 | -28% | 2.54 | -18% |
| 0.65 x K, cap 14, wet bulb 31.5-35 F | 1.947 | 1.70 | -26% | 2.55 | -15% |
| 0.65 x K, cap 14, wet bulb 31.5-34.5 F | 1.948 | 1.70 | -26% | 2.55 | -16% |
| 0.65 x K, cap 14, wet bulb 30.5-34.5 F | 1.948 | 1.70 | -28% | 2.54 | -18% |
| 0.65 x K, cap 14, wet bulb 31.5-34 F | 1.949 | 1.70 | -27% | 2.55 | -16% |
| 0.65 x K, cap 13, wet bulb 30.5-35 F | 1.950 | 1.70 | -27% | 2.55 | -17% |
| 0.65 x K, cap 13, wet bulb 31-35 F | 1.950 | 1.70 | -27% | 2.55 | -16% |

## One-parameter sensitivity (others at current; full window, corrected, all stations)

- mult: 0.6 -> J 2.012, snow-day bias -35%, all-day bias -21%; 0.65 -> J 1.991, snow-day bias -30%, all-day bias -16%; 0.7 -> J 1.991, snow-day bias -26%, all-day bias -11%; 0.75 -> J 2.000, snow-day bias -23%, all-day bias -7%; 0.8 -> J 2.015, snow-day bias -21%, all-day bias -4%; 0.85 -> J 2.033, snow-day bias -19%, all-day bias -2%; 0.9 -> J 2.050, snow-day bias -18%, all-day bias +0%; 0.95 -> J 2.067, snow-day bias -17%, all-day bias +2%; 1 -> J 2.083, snow-day bias -16%, all-day bias +4%
- cap: 8 -> J 2.068, snow-day bias -33%, all-day bias -19%; 9 -> J 2.011, snow-day bias -28%, all-day bias -12%; 10 -> J 2.000, snow-day bias -23%, all-day bias -7%; 11 -> J 2.002, snow-day bias -20%, all-day bias -4%; 12 -> J 2.001, snow-day bias -19%, all-day bias -2%; 13 -> J 1.996, snow-day bias -18%, all-day bias 0%; 14 -> J 1.992, snow-day bias -17%, all-day bias +0%
- lo: 30 -> J 1.998, snow-day bias -25%, all-day bias -10%; 30.5 -> J 1.998, snow-day bias -24%, all-day bias -9%; 31 -> J 2.000, snow-day bias -23%, all-day bias -7%; 31.5 -> J 2.007, snow-day bias -22%, all-day bias -6%; 32 -> J 2.015, snow-day bias -21%, all-day bias -4%
- hi: 33 -> J 2.009, snow-day bias -25%, all-day bias -10%; 33.5 -> J 2.003, snow-day bias -24%, all-day bias -8%; 34 -> J 2.000, snow-day bias -23%, all-day bias -7%; 34.5 -> J 2.002, snow-day bias -23%, all-day bias -6%; 35 -> J 2.004, snow-day bias -22%, all-day bias -5%

## Held-out checks (corrected alignment)

Fit on one fold, score on the other. Improvement = J on the held-out data relative to the current constants (2.00).

| fit on | test on | fitted params | test J (current = 2.000) | test snow-day MAE cur -> fit | test storm MAE cur -> fit | test bias cur -> fit |
|---|---|---|---|---|---|---|
| A stations, full | B stations, full | 0.7 x K, cap 14, wet bulb 32-35 F | 2.018 | 1.70 -> 1.71 | 2.65 -> 2.69 | -21% -> -17% |
| B stations, full | A stations, full | 0.65 x K, cap 14, wet bulb 30-34.5 F | 1.980 | 1.76 -> 1.74 | 2.63 -> 2.61 | -26% -> -32% |
| all stations, orig | all stations, late | 0.75 x K, cap 10, wet bulb 31-35 F | 2.017 | 1.77 -> 1.77 | 3.03 -> 3.08 | -23% -> -22% |
| A stations, orig | B stations, late | 0.95 x K, cap 9, wet bulb 31.5-35 F | 2.229 | 1.80 -> 1.91 | 3.25 -> 3.80 | -19% -> -18% |
| B stations, orig | A stations, late | 0.75 x K, cap 10, wet bulb 30-35 F | 1.991 | 1.73 -> 1.72 | 2.83 -> 2.82 | -27% -> -27% |

## Per model, full window, corrected (current vs 0.65 x K, cap 14, wet bulb 30.5-35 F)

| model | snow-day MAE cur -> best | bias cur -> best | storm MAE cur -> best | storm bias cur -> best |
|---|---|---|---|---|
| gfs | 1.88 -> 1.86 | -29% -> -32% | 2.93 -> 2.83 | -22% -> -25% |
| ecmwf | 1.62 -> 1.60 | -17% -> -21% | 2.65 -> 2.48 | -2% -> -5% |
| nbm | 1.68 -> 1.64 | -24% -> -28% | 2.34 -> 2.30 | -16% -> -20% |

## Verdict

- "snow days" and "storms" above count station x model rows (3 models): the full window has 433 station snow days (225 in the original window), 206 station storms.
- Timing: the corrected reading lines up with every model (r 0.85-0.90 for water, 0.77-0.82 for depth) and the old one does not (r 0.32-0.35 water, 0.13-0.15 depth). The off-by-one inflated daily snow-day error by ~70% (1.73" -> 2.95") but hardly moved the best-fit constants: the old-alignment fit on the original window is 0.70 x K / cap 10 / 31.5-35 F, next to the current 0.75 / 10 / 31-34. Storm totals absorb the shift, so the constants did not soak up the timing error.
- Best fit on all data (0.65 x K, cap 14, 30.5-35 F) improves J by only 2.8% in sample (snow-day MAE 1.73 -> 1.70, storm MAE 2.64 -> 2.54) and fails held-out tests: worse on fold B when fit on A (2.018), worse on Dec when fit on Oct-Nov (2.017, 2.229). The surface is flat (every one-parameter move from current is within +/-1% of J except mult >= 0.85 or cap 8).
- Recommendation: keep 0.75 x Kuchera, cap 10, wet bulb 31-34 F. Swap the header's provenance to this refit if wanted.
- Note: the current constants run ~7% low on all-day net depth gain (-13% on storm totals). MAE prefers this mild shrinkage; an unbiased setting would be ~0.9 x K (or cap 13-14) at a 2-4% cost in MAE.
