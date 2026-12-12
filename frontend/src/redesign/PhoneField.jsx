
import React, { useEffect, useState } from "react";
import {
  getCountries,
  getCountryCallingCode,
  parsePhoneNumberFromString,
} from "libphonenumber-js";

const DEFAULT_COUNTRY = "IN";

const COUNTRIES = getCountries()
  .map((iso) => ({
    iso,
    name:
      new Intl.DisplayNames(["en"], { type: "region" }).of(iso) ||
      iso,
    code: `+${getCountryCallingCode(iso)}`,
  }))
  .sort((a, b) => a.name.localeCompare(b.name));

function getFlag(iso) {
  return String.fromCodePoint(
    ...[...iso].map((char) => 127397 + char.charCodeAt(0))
  );
}

function parseValue(value) {
  if (!value) {
    return { country: DEFAULT_COUNTRY, national: "" };
  }

  const phone = parsePhoneNumberFromString(String(value));

  if (phone) {
    return {
      country: phone.country || DEFAULT_COUNTRY,
      national: phone.nationalNumber || "",
    };
  }

  return {
    country: DEFAULT_COUNTRY,
    national: String(value).replace(/\D/g, ""),
  };
}

export default function PhoneField({ value = "", onChange }) {
  const [state, setState] = useState(() => parseValue(value));

  const country =
    COUNTRIES.find((c) => c.iso === state.country) ||
    COUNTRIES.find((c) => c.iso === DEFAULT_COUNTRY);

  useEffect(() => {
    const incoming = parseValue(value);

    setState((current) => {
      if (
        current.country === incoming.country &&
        current.national === incoming.national
      ) {
        return current;
      }

      return incoming;
    });
  }, [value]);

  const update = (iso, raw) => {
    const selectedCountry = COUNTRIES.find((c) => c.iso === iso);
    if (!selectedCountry) return;

    const national = raw.replace(/\D/g, "").slice(0, 15);

    setState({ country: iso, national });

    onChange?.(
      national ? `${selectedCountry.code}${national}` : ""
    );
  };

  return (
    <>
      <style>{`
        .sai-phone-wrapper {
          display: flex;
          align-items: center;
          gap: 8px;
          width: 100%;
        }

        .sai-country-select {
          appearance: none;
          -webkit-appearance: none;
          flex: 0 0 105px;
          width: 105px;
          height: 48px;
          padding: 0 27px 0 12px;
          border: 1px solid #ded3bd;
          border-radius: 12px;
          background-color: #faf9f6;
          color: #581d30;
          font-size: 14px;
          font-weight: 600;
          cursor: pointer;
          outline: none;
          box-sizing: border-box;

          background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='14' height='14' viewBox='0 0 24 24' fill='none' stroke='%23581d30' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E");
          background-repeat: no-repeat;
          background-position: right 8px center;
          transition: border-color 0.2s, box-shadow 0.2s;
        }

        .sai-country-select:hover,
        .sai-country-select:focus {
          border-color: #b89a62;
        }

        .sai-country-select:focus,
        .sai-phone-input:focus {
          box-shadow: 0 0 0 3px rgba(184,154,98,0.12);
        }

        .sai-country-select option {
          background: #fff;
          color: #581d30;
          font-size: 14px;
        }

        .sai-phone-input {
          flex: 1;
          width: 100%;
          min-width: 0;
          height: 48px;
          padding: 0 14px;
          border: 1px solid #ded3bd;
          border-radius: 12px;
          background: #faf9f6;
          color: #581d30;
          font-size: 15px;
          outline: none;
          box-sizing: border-box;
          transition: border-color 0.2s, box-shadow 0.2s;
        }

        .sai-phone-input::placeholder {
          color: #99958e;
          opacity: 1;
        }

        .sai-phone-input:focus {
          border-color: #b89a62;
        }

        @media (max-width: 480px) {
          .sai-country-select {
            flex-basis: 98px;
            width: 98px;
            height: 46px;
            font-size: 13px;
          }

          .sai-phone-input {
            height: 46px;
            font-size: 14px;
          }
        }
      `}</style>

      <div className="sai-phone-wrapper">
        <select
          className="sai-country-select"
          value={state.country}
          onChange={(e) =>
            update(e.target.value, state.national)
          }
          aria-label="Select country calling code"
        >
          {COUNTRIES.map((c) => (
            <option key={c.iso} value={c.iso}>
              {getFlag(c.iso)} {c.code}
            </option>
          ))}
        </select>

        <input
          className="sai-phone-input"
          type="tel"
          value={state.national}
          onChange={(e) =>
            update(state.country, e.target.value)
          }
          inputMode="numeric"
          autoComplete="tel-national"
          maxLength={15}
          placeholder={
            state.country === "IN"
              ? "98765 43210"
              : "Mobile number"
          }
          aria-label="Mobile number"
        />
      </div>
    </>
  );
}
