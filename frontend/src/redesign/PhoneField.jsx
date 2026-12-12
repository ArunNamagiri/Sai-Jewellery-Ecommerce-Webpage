
import React, { useEffect, useState } from "react";
import {
  getCountries,
  getCountryCallingCode,
  parsePhoneNumberFromString,
} from "libphonenumber-js";

// Default country
const DEFAULT_COUNTRY = "IN";

// Country display names
const displayNames = new Intl.DisplayNames(["en"], {
  type: "region",
});

// Get all supported countries
const COUNTRIES = getCountries()
  .map((iso) => ({
    iso,
    name: displayNames.of(iso) || iso,
    code: `+${getCountryCallingCode(iso)}`,
  }))
  .sort((a, b) => a.name.localeCompare(b.name));

// Generate country flag emoji
function getFlag(iso) {
  return String.fromCodePoint(
    ...[...iso].map((char) => 127397 + char.charCodeAt(0))
  );
}

// Parse international phone number
function parseValue(value) {
  if (!value) {
    return {
      country: DEFAULT_COUNTRY,
      national: "",
    };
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

  // Sync with parent value
  useEffect(() => {
    if (!value) {
      setState((current) => ({
        ...current,
        national: "",
      }));
      return;
    }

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

  // Update phone number
  const update = (iso, raw) => {
    const selectedCountry = COUNTRIES.find(
      (c) => c.iso === iso
    );

    if (!selectedCountry) return;

    const national = raw.replace(/\D/g, "").slice(0, 15);

    setState({
      country: iso,
      national,
    });

    // Preserve existing API format
    onChange?.(
      national
        ? `${selectedCountry.code}${national}`
        : ""
    );
  };

  return (
    <>
      <style>{`
        .sai-phone-wrapper {
          display: flex;
          align-items: stretch;
          gap: 12px;
          width: 100%;
        }

        .sai-country-select {
          appearance: none;
          -webkit-appearance: none;
          flex: 0 0 40%;
          min-width: 0;
          height: 64px;
          padding: 0 38px 0 16px;
          border: 1px solid #ded3bd;
          border-radius: 18px;
          background-color: #faf9f6;
          color: #581d30;
          font-size: 17px;
          font-weight: 500;
          cursor: pointer;
          outline: none;
          transition: border-color 0.2s, box-shadow 0.2s;

          background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='18' height='18' viewBox='0 0 24 24' fill='none' stroke='%23581d30' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E");

          background-repeat: no-repeat;
          background-position: right 13px center;
        }

        .sai-country-select:hover {
          border-color: #b89a62;
        }

        .sai-country-select:focus {
          border-color: #b89a62;
          box-shadow: 0 0 0 3px rgba(184,154,98,0.14);
        }

        .sai-country-select option {
          background: #ffffff;
          color: #581d30;
          font-size: 15px;
        }

        .sai-phone-input {
          flex: 1;
          width: 100%;
          min-width: 0;
          height: 64px;
          padding: 0 20px;
          border: 1px solid #ded3bd;
          border-radius: 18px;
          background: #faf9f6;
          color: #581d30;
          font-size: 17px;
          font-weight: 400;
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
          box-shadow: 0 0 0 3px rgba(184,154,98,0.14);
        }

        @media (max-width: 480px) {
          .sai-phone-wrapper {
            gap: 8px;
          }

          .sai-country-select {
            flex-basis: 43%;
            height: 56px;
            padding-left: 10px;
            padding-right: 29px;
            font-size: 14px;
            border-radius: 14px;
            background-position: right 9px center;
          }

          .sai-phone-input {
            height: 56px;
            padding: 0 12px;
            font-size: 15px;
            border-radius: 14px;
          }
        }
      `}</style>

      <div className="sai-phone-wrapper">

        {/* Country selector */}
        <select
          className="sai-country-select"
          value={state.country}
          onChange={(e) =>
            update(e.target.value, state.national)
          }
          aria-label="Select country and calling code"
        >
          {COUNTRIES.map((c) => (
            <option key={c.iso} value={c.iso}>
              {getFlag(c.iso)} {c.name} {c.code}
            </option>
          ))}
        </select>

        {/* Mobile number */}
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
              : "Enter mobile number"
          }
          aria-label="Mobile number"
        />

      </div>
    </>
  );
}
