# Real COVID-19 data (module M5, FR-14)

`owid-north-macedonia.csv` holds the Macedonia rows (OWID's `location` is `North Macedonia`) of Our World in Data's
`public/data/cases_deaths/full_data.csv`
(https://github.com/owid/covid-19-data/tree/master/public/data/cases_deaths), downloaded on 2026-12-21.

- **Source:** Our World in Data, COVID-19 dataset, based on WHO figures. Licence: **CC BY 4.0**
  (credit "Our World in Data" wherever the data is shown; the `/data` page does).
- **Columns:** `date, location, new_cases, new_deaths, total_cases, total_deaths` (the first columns of OWID's file, unchanged).
- **Weekly numbers:** WHO reports Macedonia once a week, so `new_cases` and `new_deaths` are on Sundays
  (the total for the week ending that day) and 0 on the other days. The data covers 2020-01-05 to 2024-08-04
  and is final: OWID no longer updates it.

The API imports this file into the `covid_daily` table when the table has no rows for the country
(on the first start after a deploy). An admin can import it again with `POST /api/covid/MKD/import`.

To refresh the snapshot, download OWID's `full_data.csv` again, keep the header and the `North Macedonia`
rows of the six columns above, and save it here under the same name.
