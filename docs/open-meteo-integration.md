# Open-Meteo climate normals and anomalies

The climate analysis page is a point-based analysis using Open-Meteo. Values
represent reanalysis grid data for the selected coordinate, not a station
observation or a district-wide average. Its results are separate from the
portal's existing district summaries, which use ERA5-Land temperature and
CHIRPS rainfall data processed by the data pipeline.

## Data flow

1. `GET /api/climate/locations?query=...` searches the Open-Meteo Geocoding API
   with `countryCode=PK`. Only Pakistan results within the portal's supported
   coordinate envelope are returned.
2. The user selects a location and variable. Monthly analysis accepts a date
   range and independent normal years; daily analysis accepts one calendar date
   and a sample-window length in years.
3. `POST /api/climate/anomalies` requests daily data from the Open-Meteo
   Historical Weather API. Temperature uses ERA5-Land; precipitation uses ERA5
   because the ERA5-Land archive does not provide usable precipitation values.
4. The backend computes the user-selected climatological reference values and
   anomalies, then returns chart-ready points plus source, model, units, and
   date metadata. Daily analysis can include today's provisional Forecast API
   estimate; it is flagged in the response and is not a finalized observation.
5. `GET /api/climate/current` reads the separate Forecast API current snapshot.
   The frontend labels it as a model snapshot, not as a historical observation.

## Variables, aggregation, and equations

Supported daily variables:

| API variable | Description | Unit | Monthly aggregation |
| --- | --- | --- | --- |
| `temperature_2m_mean` | Mean 2 m air temperature | °C | Mean of daily means in each complete calendar month |
| `temperature_2m_max` | Maximum 2 m air temperature | °C | Mean of daily maximum values in each complete calendar month |
| `temperature_2m_min` | Minimum 2 m air temperature | °C | Mean of daily minimum values in each complete calendar month |
| `precipitation_sum` | Daily precipitation total | mm | Sum of daily totals in each complete calendar month |

Temperature comes from ERA5-Land at approximately 0.1° resolution; precipitation
comes from ERA5 at approximately 0.25° resolution. The API response identifies
the selected model so the different grid scales are visible to users.

For monthly charts, the normal for a calendar month is the average of that
month's complete monthly values across the selected reference years. For daily
analysis, the selected month/day is sampled once per calendar year, ending in
the selected date's year. For example, a 30-year sample ending on 2026-12-10
uses 1997-12-10 through 2026-12-10: exactly 30 observations. The daily normal
is their mean, and each year's daily anomaly is its value minus that mean. The
selected-date observation also receives its ascending rank and empirical
percentile (`rank / sample count * 100`, with ties ranked at the highest tied
position). February 29 is not accepted because it does not occur in every year.
The monthly response also includes the 12-month normal cycle, independent of
the selected analysis range, with the number of complete reference years used
for each calendar month.

Temperature and precipitation absolute anomaly:

```text
anomaly = analysis value - normal
```

For precipitation, the API also returns a percentage anomaly when the normal
is greater than zero:

```text
percent anomaly = (analysis value - normal) / normal * 100
```

The API omits percentage anomaly when the normal is zero. Monthly requests must
use complete calendar-month boundaries, and incomplete monthly records are
excluded rather than presented as full-month values. Daily analysis requires a
complete same-date observation for every requested year; it returns an explicit
unavailable-data error rather than calculating statistics from a shortened
sample. The analysis period starts in 1950 in the UI, while ERA5 precipitation
data itself is available from 1940.

## Interpreting a selected normal period

Monthly reference years are user-selectable and independent of the analysis
dates; the default is 1991–2020. Daily analysis uses a trailing sample window ending in the selected date's year.
A 30-year daily sample is a 30-year reference average, but should not be called
an official standard climate normal unless it matches the defined standard
period for the study. If the selected date is today, its provisional estimate
is included as the final sample value and clearly flagged in the UI.

The monthly Overview also groups the monthly anomaly series by calendar month
and charts the mean anomaly for each month across the selected analysis period.
This seasonal summary is distinct from the month-specific reference normals
and is based only on analyzed months with complete data.

The Historical Weather API may lag the present by several days. The archive
analysis uses a conservative five-day delay. When the selected daily reference
date is today, the backend adds the Forecast API's full-day model estimate to
the matching-date sample: mean temperature is averaged from the 24 hourly
temperature estimates, while maximum/minimum temperature and precipitation use
their daily forecast fields. This current-day value is provisional, can change
as forecast runs update, and may use a different model from the historical
baseline. It is marked `is_provisional` in its response point. Current
conditions use a separate forecast snapshot and are not archive observations.

## Endpoints

- `GET /api/climate/locations?query=lahore`
- `POST /api/climate/anomalies`
- `GET /api/climate/current?name=...&latitude=...&longitude=...`

The anomaly endpoint accepts `location_name`, `latitude`, `longitude`,
`variable`, `frequency`, `start_date`, `end_date`, `normal_start_year`, and
`normal_end_year`. For daily requests, `start_date` and `end_date` are the same
reference date and the normal years encode the sample window. Response points
include `date`, `value`, `normal`, `anomaly`, optional precipitation
`percent_anomaly`, and the selected-date `rank` and `percentile` for daily
analysis. Monthly responses also include `monthly_normals`: the calendar-month
normal mean and complete reference-year sample count for each available month.

Daily and monthly results can be downloaded as interactive HTML charts. Monthly
exports include a separate chart of mean anomaly by calendar month across the
selected analysis period. The latest analyzed period is highlighted in red in
the value and anomaly time-series charts. Monthly chart axes label the year at
spaced intervals to keep long series readable. Exported charts load Chart.js
from its CDN and therefore require an internet connection when opened.

During local development, the Vite server proxies same-origin `/api` requests
to `http://127.0.0.1:8000`. Start the FastAPI backend as well as the frontend;
the proxy avoids browser CORS for local development but cannot replace the
backend process. If configuring `VITE_API_BASE_URL` manually, use `/api` to
keep requests on the Vite proxy.

## Attribution and usage

The UI links to Open-Meteo and displays attribution with the result. Review
Open-Meteo's current [terms](https://open-meteo.com/en/terms) before deployment;
the free API is for non-commercial use and is subject to attribution and usage
limits.
