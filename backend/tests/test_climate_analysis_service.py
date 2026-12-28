from datetime import date

import pandas as pd
import pytest

from app.schemas.climate import ClimateAnalysisRequest
from app.services import climate_analysis_service, open_meteo_client


def _daily_payload(
    start: str, end: str, variable: str, value_by_year: dict[int, float]
):
    dates = pd.date_range(start, end, freq="D")
    values = [value_by_year[item.year] for item in dates]
    return {
        "daily": {
            "time": dates.strftime("%Y-%m-%d").tolist(),
            variable: values,
        }
    }


def test_monthly_anomaly_uses_user_selected_reference_period(monkeypatch):
    variable = "temperature_2m_mean"
    payload = _daily_payload(
        "2020-01-01",
        "2021-12-31",
        variable,
        {2020: 10.0, 2021: 12.0},
    )
    monkeypatch.setattr(
        climate_analysis_service,
        "_latest_available_date",
        lambda: date(2021, 12, 31),
    )
    monkeypatch.setattr(
        climate_analysis_service,
        "_archive_data",
        lambda *_args: payload,
    )
    request = ClimateAnalysisRequest(
        location_name="Lahore, Punjab, Pakistan",
        latitude=31.52,
        longitude=74.36,
        variable=variable,
        frequency="monthly",
        start_date=date(2021, 1, 1),
        end_date=date(2021, 12, 31),
        normal_start_year=2020,
        normal_end_year=2020,
    )

    response = climate_analysis_service.calculate_anomalies(request)

    assert len(response["points"]) == 12
    assert response["points"][0]["value"] == pytest.approx(12)
    assert response["points"][0]["normal"] == pytest.approx(10)
    assert response["points"][0]["anomaly"] == pytest.approx(2)
    assert response["normal_start_year"] == 2020
    assert [normal["month"] for normal in response["monthly_normals"]] == list(
        range(1, 13)
    )
    assert all(
        normal["value"] == pytest.approx(10)
        and normal["sample_years"] == 1
        for normal in response["monthly_normals"]
    )


def test_monthly_normal_cycle_is_independent_of_analysis_month(monkeypatch):
    variable = "temperature_2m_mean"
    payload = _daily_payload(
        "2020-01-01",
        "2021-12-31",
        variable,
        {2020: 10.0, 2021: 12.0},
    )
    monkeypatch.setattr(
        climate_analysis_service,
        "_latest_available_date",
        lambda: date(2021, 12, 31),
    )
    monkeypatch.setattr(
        climate_analysis_service,
        "_archive_data",
        lambda *_args: payload,
    )
    request = ClimateAnalysisRequest(
        location_name="Lahore, Punjab, Pakistan",
        latitude=31.52,
        longitude=74.36,
        variable=variable,
        frequency="monthly",
        start_date=date(2021, 6, 1),
        end_date=date(2021, 6, 30),
        normal_start_year=2020,
        normal_end_year=2020,
    )

    response = climate_analysis_service.calculate_anomalies(request)

    assert len(response["points"]) == 1
    assert len(response["monthly_normals"]) == 12
    assert response["monthly_normals"][5]["month"] == 6
    assert response["monthly_normals"][5]["value"] == pytest.approx(10)


def test_monthly_precipitation_anomaly_and_zero_normal(monkeypatch):
    variable = "precipitation_sum"
    payload = _daily_payload(
        "2020-01-01",
        "2021-12-31",
        variable,
        {2020: 0.0, 2021: 1.0},
    )
    monkeypatch.setattr(
        climate_analysis_service,
        "_latest_available_date",
        lambda: date(2021, 12, 31),
    )
    monkeypatch.setattr(
        climate_analysis_service,
        "_archive_data",
        lambda *_args: payload,
    )
    request = ClimateAnalysisRequest(
        location_name="Lahore, Punjab, Pakistan",
        latitude=31.52,
        longitude=74.36,
        variable=variable,
        frequency="monthly",
        start_date=date(2021, 1, 1),
        end_date=date(2021, 12, 31),
        normal_start_year=2020,
        normal_end_year=2020,
    )

    response = climate_analysis_service.calculate_anomalies(request)

    assert response["points"][0]["value"] == pytest.approx(31)
    assert response["points"][0]["normal"] == pytest.approx(0)
    assert response["points"][0]["anomaly"] == pytest.approx(31)
    assert response["points"][0]["percent_anomaly"] is None
    assert response["model"] == "ERA5"


def test_current_day_daily_analysis_includes_provisional_forecast(monkeypatch):
    variable = "temperature_2m_mean"
    payload = _daily_payload(
        "2020-01-01",
        "2021-12-26",
        variable,
        {2020: 10.0, 2021: 20.0},
    )
    target_date = date(2021, 12, 31)
    monkeypatch.setattr(
        climate_analysis_service,
        "_current_date",
        lambda: target_date,
    )
    monkeypatch.setattr(
        climate_analysis_service,
        "_latest_available_date",
        lambda: date(2021, 12, 26),
    )
    monkeypatch.setattr(
        climate_analysis_service,
        "_archive_data",
        lambda *_args: payload,
    )
    monkeypatch.setattr(
        climate_analysis_service.open_meteo_client,
        "fetch_current_day_estimate",
        lambda *_args: 30.0,
    )
    request = ClimateAnalysisRequest(
        location_name="Lahore, Punjab, Pakistan",
        latitude=31.52,
        longitude=74.36,
        variable=variable,
        frequency="daily",
        start_date=target_date,
        end_date=target_date,
        normal_start_year=2020,
        normal_end_year=2021,
    )

    response = climate_analysis_service.calculate_anomalies(request)

    assert len(response["points"]) == 2
    assert response["points"][-1]["value"] == pytest.approx(30)
    assert response["points"][-1]["normal"] == pytest.approx(20)
    assert response["points"][-1]["anomaly"] == pytest.approx(10)
    assert response["points"][-1]["is_provisional"] is True
    assert response["source"] == "Open-Meteo Historical Weather API + Forecast API"
    assert "provisional current day" in response["model"]


def test_current_day_mean_temperature_uses_24_local_hourly_estimates(monkeypatch):
    hourly_times = [
        f"2021-12-31T{hour:02d}:00"
        for hour in range(24)
    ]
    monkeypatch.setattr(
        open_meteo_client,
        "_get_json",
        lambda _url, _params: {
            "hourly": {
                "time": hourly_times,
                "temperature_2m": [float(hour) for hour in range(24)],
            }
        },
    )

    estimate = open_meteo_client.fetch_current_day_estimate(
        31.52,
        74.36,
        date(2021, 12, 31),
        "temperature_2m_mean",
    )

    assert estimate == pytest.approx(11.5)


def test_current_day_precipitation_uses_daily_forecast(monkeypatch):
    captured_params = {}

    def forecast_response(_url, params):
        captured_params.update(params)
        return {
            "daily": {
                "time": ["2021-12-31"],
                "precipitation_sum": [4.25],
            }
        }

    monkeypatch.setattr(open_meteo_client, "_get_json", forecast_response)

    estimate = open_meteo_client.fetch_current_day_estimate(
        31.52,
        74.36,
        date(2021, 12, 31),
        "precipitation_sum",
    )

    assert estimate == pytest.approx(4.25)
    assert captured_params["daily"] == "precipitation_sum"
    assert captured_params["timezone"] == "Asia/Karachi"


@pytest.mark.parametrize(
    ("variable", "expected_model"),
    [
        ("temperature_2m_mean", "era5_land"),
        ("precipitation_sum", "era5"),
    ],
)
def test_archive_uses_a_model_that_supports_the_selected_variable(
    monkeypatch, variable, expected_model
):
    captured_params = {}

    def capture_request(_url, params):
        captured_params.update(params)
        return {"daily": {}}

    monkeypatch.setattr(open_meteo_client, "_get_json", capture_request)

    open_meteo_client.fetch_daily_archive(
        31.558,
        74.351,
        date(2020, 1, 1),
        date(2020, 1, 2),
        variable,
    )

    assert captured_params["models"] == expected_model


def test_daily_analysis_uses_same_calendar_date_for_each_sample_year(monkeypatch):
    variable = "temperature_2m_max"
    sample_values = {year: float(year - 1990) for year in range(1992, 2022)}
    payload = _daily_payload(
        "1992-01-01",
        "2021-12-31",
        variable,
        sample_values,
    )
    monkeypatch.setattr(
        climate_analysis_service,
        "_latest_available_date",
        lambda: date(2021, 1, 3),
    )
    monkeypatch.setattr(
        climate_analysis_service,
        "_archive_data",
        lambda *_args: payload,
    )
    request = ClimateAnalysisRequest(
        location_name="Lahore, Punjab, Pakistan",
        latitude=31.52,
        longitude=74.36,
        variable=variable,
        frequency="daily",
        start_date=date(2021, 1, 2),
        end_date=date(2021, 1, 2),
        normal_start_year=1992,
        normal_end_year=2021,
    )

    response = climate_analysis_service.calculate_anomalies(request)

    assert len(response["points"]) == 30
    assert [point["date"] for point in response["points"]] == [
        date(year, 1, 2) for year in range(1992, 2022)
    ]
    assert response["points"][0]["normal"] == pytest.approx(16.5)
    assert response["points"][-1]["anomaly"] == pytest.approx(14.5)
    assert response["points"][-1]["rank"] == 30
    assert response["points"][-1]["percentile"] == pytest.approx(100)


def test_daily_analysis_rejects_missing_sample_year(monkeypatch):
    variable = "temperature_2m_mean"
    payload = {
        "daily": {
            "time": ["2020-06-15", "2021-06-15"],
            variable: [None, 22.0],
        }
    }
    monkeypatch.setattr(
        climate_analysis_service,
        "_latest_available_date",
        lambda: date(2021, 12, 31),
    )
    monkeypatch.setattr(
        climate_analysis_service,
        "_archive_data",
        lambda *_args: payload,
    )
    request = ClimateAnalysisRequest(
        location_name="Lahore, Punjab, Pakistan",
        latitude=31.52,
        longitude=74.36,
        variable=variable,
        frequency="daily",
        start_date=date(2021, 6, 15),
        end_date=date(2021, 6, 15),
        normal_start_year=2020,
        normal_end_year=2021,
    )

    with pytest.raises(
        climate_analysis_service.ClimateDataUnavailable,
        match="Only 1 of 2",
    ):
        climate_analysis_service.calculate_anomalies(request)


def test_monthly_request_requires_full_calendar_months():
    with pytest.raises(ValueError, match="first day of a month"):
        ClimateAnalysisRequest(
            location_name="Lahore",
            latitude=31.52,
            longitude=74.36,
            variable="temperature_2m_mean",
            frequency="monthly",
            start_date=date(2020, 1, 2),
            end_date=date(2020, 1, 31),
            normal_start_year=1991,
            normal_end_year=2020,
        )


def test_daily_request_requires_one_reference_date():
    with pytest.raises(ValueError, match="one reference calendar date"):
        ClimateAnalysisRequest(
            location_name="Lahore",
            latitude=31.52,
            longitude=74.36,
            variable="temperature_2m_mean",
            frequency="daily",
            start_date=date(2020, 1, 1),
            end_date=date(2020, 1, 2),
            normal_start_year=1991,
            normal_end_year=2020,
        )


def test_daily_request_rejects_leap_day_sample():
    with pytest.raises(ValueError, match="February 29"):
        ClimateAnalysisRequest(
            location_name="Lahore",
            latitude=31.52,
            longitude=74.36,
            variable="temperature_2m_mean",
            frequency="daily",
            start_date=date(2020, 2, 29),
            end_date=date(2020, 2, 29),
            normal_start_year=1991,
            normal_end_year=2020,
        )
