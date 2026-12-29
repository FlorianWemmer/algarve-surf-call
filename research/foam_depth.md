# Does a slope-dependent breaking depth improve the preview?

Keep the current depth rule. On 21 dates reserved for testing, the candidate improved mean absolute error by 0.60 m. The paired 95% interval ranged from a 3.85 m loss to a 4.71 m gain. Larger waves and the stricter satellite proxy both got worse.

| Sample | Dates | Usable beach-days | Existing error (m) | Trial error (m) |
|---|---:|---:|---:|---:|
| Development | 37 | 134 | 37.01 | 32.71 |
| Development, face ≥2.5 m | 17 | 41 | 43.96 | 32.21 |
| Test | 21 | 61 | 38.52 | 37.92 |
| Test, face ≥2.5 m | 8 | 15 | 35.15 | 36.69 |
| Test, stricter mask | 21 | 56 | 31.96 | 35.34 |
| Test, stricter mask and face ≥2.5 m | 8 | 15 | 36.64 | 40.47 |

The test used Amado, Arrifana, Beliche, Cordoama and Tonel. Before opening the test results, I required improvement overall and on large waves for both masks, a positive lower confidence limit for the primary improvement, at most 2 m loss on smaller waves, at most .01 loss of overlap, and no lost contours or eligible cases. The candidate failed the error criteria. On 14 Arrifana test dates the primary error fell from 35.3 to 29.3 m. Choosing a separate Arrifana rule now would require fresh dates to test it.

### What changed in the trial

The [renderer](https://github.com/FlorianWemmer/algarve-surf-call/blob/4acbbed0/web/ocean.js) takes a set face in metres and aims for the face divided by 0.78 in water depth. The minimum target is 0.65 m. This experiment inverted [Goda’s regular-wave equation 6](https://www.ancientportsantiques.com/wp-content/uploads/Documents/ENGINEERING/Maritime/BW/WaveBreaking-Goda2010.pdf#page=6). I used the model’s approximate face fraction of 0.8 to estimate trough-to-crest height H and took L = 9.81 T² / (2π). The slope s came from bed samples 20 m either side of the original centre transect crossing.

    depth = -L log(1 - H / (0.17 L)) / (1.5 π (1 + 11 s^(4/3)))

The candidate used that depth for dispersion, group velocity, orbital excursion and the contour search. It used H in the shoreward flux profiles, the trial H/depth ratio for onset and the corresponding onset energy fraction to normalise roller intensity. The displayed face stayed unchanged. It retained the original calculation if the slope lay outside (0, .1], the inversion failed, H/depth was at most .4, or a connected contour was missing or narrower than half its previous width. No forecast weights changed.

### How to read the evidence

[Beach-day results](lab/foam_depth.csv) contain modified Copernicus Sentinel data 2017–2026. The scene column identifies [Earth Search Sentinel-2 L2A items](https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a). I used unflagged entries in the [satellite archive](lab/satellite/satellite.json.gz) with stored wave inputs, and reserved 21 additional dates with full weather from 2023 onward after exploring the first 37. The test split applies to this change only. Some dates informed sand maps or earlier work. Conditions came from the archived hour containing the acquisition in Lisbon time. The tide came from the acquisition timestamp.

- For each surveyed cell in the [foam replay](lab/foam.py) within 299 m along each axis and in 0–6 m of water, take the nearest 10 m satellite pixel. Use harmonised surface reflectance once. Exclude missing values. Select blue ≥.065 and near infrared .02–.50. The strict mask starts at .04. The thresholds approximate the earlier December masks. Bright sand, cloud and persistent foam can all affect the result.
- Compare 31 phases across the set cycle. Average pre-lighting foam in a 9 × 9 render sample, requiring over 40 visible water samples. The threshold is 13/255. Count satellite foam only over the same visible cells. IoU is the mean intersection over union across phases. Width is the connected contour half-width in metres, zero for a fallback.
- Estimate each outer edge by the 90th percentile seaward distance in 11 strips spaced 50 m apart from −250 to +250 m. Require four foam cells on each side in at least 16 phases per strip. Take the median paired difference across phases, then the median over at least six strips. A positive edge error means the rendered edge lies farther offshore. Blank entries have insufficient coverage.
- For the table, pair usable rows, average absolute errors within each date, then average the date means. Resample paired date means 10,000 times with replacement using NumPy default_rng(129) and take the 2.5 and 97.5 percentiles. The interval does not cover bathymetry or classification uncertainty.

Whitewater can remain long after a crest passes. Direct observations of where sets start breaking, with a known tide and camera pose, would help separate the breaking depth from the lifetime of foam.
