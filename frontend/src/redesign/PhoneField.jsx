import React, { useEffect, useState, useRef } from "react";
import "flag-icons/css/flag-icons.min.css";
import {
  getCountries,
  getCountryCallingCode,
  parsePhoneNumberFromString,
} from "libphonenumber-js";

function getMaxLength(iso) {
  return iso === "IN" ? 10 : 15;
}

const DEFAULT_COUNTRY = "IN";

const displayNames = new Intl.DisplayNames(["en"], {
  type: "region",
});

const COUNTRIES = getCountries()
  .map((iso) => ({
    iso,
    name: displayNames.of(iso) || iso,
    code: `+${getCountryCallingCode(iso)}`,
  }))
  .sort((a, b) => a.name.localeCompare(b.name));

function parseValue(value) {
  if (!value || !String(value).trim()) {
    return {
      country: DEFAULT_COUNTRY,
      national: "",
    };
  }

  const raw = String(value).trim();

  // A value that is only a country calling code (+91, 91, "+91 ", (91)...)
  // means "no number entered yet". Show an empty box, never the code itself.
  const onlyDigits = raw.replace(/\D/g, "");
  if (onlyDigits && onlyDigits === String(getCountryCallingCode(DEFAULT_COUNTRY))) {
    return {
      country: DEFAULT_COUNTRY,
      national: "",
    };
  }

  const phone = parsePhoneNumberFromString(raw);

  if (phone) {
    return {
      country: phone.country || DEFAULT_COUNTRY,
      national: phone.nationalNumber || "",
    };
  }

  // The library could not parse a partial number. Drop the country code
  // (e.g. "+91") instead of treating it as digits the user typed.
  let digits = raw.replace(/\D/g, "");
  const dial = String(getCountryCallingCode(DEFAULT_COUNTRY));
  if (raw.startsWith("+") && digits.startsWith(dial)) {
    digits = digits.slice(dial.length);
  }

  return {
    country: DEFAULT_COUNTRY,
    national: digits.slice(0, 10),
  };
}

export default function PhoneField({ value = "", onChange }) {
  const [state, setState] = useState(() => parseValue(value));
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");

  const dropdownRef = useRef(null);

  const country =
    COUNTRIES.find((c) => c.iso === state.country) ||
    COUNTRIES.find((c) => c.iso === DEFAULT_COUNTRY);

  const filteredCountries = COUNTRIES.filter((c) =>
    `${c.name} ${c.code} ${c.iso}`.toLowerCase().includes(search.toLowerCase()),
  );

  useEffect(() => {
    const incoming = parseValue(value);

    setState((current) => {
      // If the parent is only echoing back what this field just reported,
      // keep what the user typed. Re-parsing it can mangle partial numbers.
      const mine = current.national
        ? `+${getCountryCallingCode(current.country)}${current.national}`
        : "";
      if (String(value || "") === mine) {
        return current;
      }

      if (
        current.country === incoming.country &&
        current.national === incoming.national
      ) {
        return current;
      }

      return incoming;
    });
  }, [value]);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setOpen(false);
        setSearch("");
      }
    };

    document.addEventListener("mousedown", handleClickOutside);

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  const update = (iso, raw) => {
    const selectedCountry = COUNTRIES.find((c) => c.iso === iso);
    if (!selectedCountry) return;

    const maxLength = getMaxLength(iso);
    const national = raw.replace(/\D/g, "").slice(0, maxLength);

    setState({ country: iso, national });

    onChange?.(national ? `${selectedCountry.code}${national}` : "");
  };

  const selectCountry = (iso) => {
    update(iso, state.national);
    setOpen(false);
    setSearch("");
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

        .sai-country-container {
          position: relative;
          flex: 0 0 105px;
          width: 105px;
        }

        .sai-country-button {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 7px;
          width: 100%;
          height: 48px;
          padding: 0 11px;
          border: 1px solid #ded3bd;
          border-radius: 12px;
          background: #faf9f6;
          color: #581d30;
          font-size: 14px;
          font-weight: 600;
          cursor: pointer;
          box-sizing: border-box;
          transition: border-color 0.2s, box-shadow 0.2s;
        }

        .sai-country-button:hover,
        .sai-country-button:focus {
          border-color: #b89a62;
          outline: none;
          box-shadow: 0 0 0 3px rgba(184,154,98,0.12);
        }

        .sai-country-button .fi {
          width: 21px;
          height: 15px;
          border-radius: 2px;
          flex-shrink: 0;
        }

        .sai-country-code {
          flex: 1;
          text-align: left;
          white-space: nowrap;
        }

        .sai-country-arrow {
          font-size: 11px;
          color: #581d30;
        }

        .sai-country-dropdown {
          position: absolute;
          top: calc(100% + 6px);
          left: 0;
          width: 300px;
          max-width: calc(100vw - 32px);
          max-height: 300px;
          background: #fff;
          border: 1px solid #ded3bd;
          border-radius: 12px;
          box-shadow: 0 8px 25px rgba(0,0,0,0.12);
          z-index: 99999;
          overflow: hidden;
          box-sizing: border-box;
        }
        .sai-country-search {
          width: 100%;
          height: 42px;
          padding: 0 12px;
          border: none;
          border-bottom: 1px solid #eee7dc;
          outline: none;
          font-size: 14px;
          color: #581d30;
          box-sizing: border-box;
        }

        .sai-country-list {
          max-height: 230px;
          overflow-y: auto;
        }

       .sai-country-option {
          display: flex;
          align-items: center;
          gap: 10px;
          width: 100%;
          min-height: 42px;
          padding: 9px 12px;
          border: none;
          background: #fff;
          color: #581d30;
          text-align: left;
          font-size: 14px;
          cursor: pointer;
          box-sizing: border-box;
        }

        .sai-country-option:hover {
          background: #faf6ee;
        }

        .sai-country-option.active {
          background: #f4eee3;
          font-weight: 600;
        }

        .sai-country-option .fi {
          width: 22px;
          height: 16px;
          border-radius: 2px;
          flex-shrink: 0;
        }

        .sai-country-option-name {
          flex: 1;
          min-width: 0;
          white-space: nowrap;
          overflow: visible;
          text-overflow: clip;
        }

        .sai-country-option-code {
          color: #806b53;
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
        }

        .sai-phone-input:focus {
          border-color: #b89a62;
          box-shadow: 0 0 0 3px rgba(184,154,98,0.12);
        }

        @media (max-width: 480px) {
          .sai-country-container {
            flex-basis: 98px;
            width: 98px;
          }

          .sai-country-button,
          .sai-phone-input {
            height: 46px;
          }

          .sai-country-dropdown {
            width: 260px;
          }

          .sai-phone-input {
            font-size: 14px;
          }
        }
      `}</style>

      <div className="sai-phone-wrapper">
        {/* Custom country dropdown */}
        <div className="sai-country-container" ref={dropdownRef}>
          <button
            type="button"
            className="sai-country-button"
            onClick={() => setOpen((prev) => !prev)}
            aria-expanded={open}
            aria-label="Select country calling code"
          >
            <span
              className={`fi fi-${state.country.toLowerCase()}`}
              aria-hidden="true"
            />

            <span className="sai-country-code">{country.code}</span>

            <span className="sai-country-arrow">{open ? "▲" : "▼"}</span>
          </button>

          {open && (
            <div className="sai-country-dropdown">
              <input
                type="text"
                className="sai-country-search"
                placeholder="Search country or code..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                autoFocus
              />

              <div className="sai-country-list">
                {filteredCountries.map((c) => (
                  <button
                    type="button"
                    key={c.iso}
                    className={`sai-country-option ${
                      state.country === c.iso ? "active" : ""
                    }`}
                    onClick={() => selectCountry(c.iso)}
                  >
                    <span
                      className={`fi fi-${c.iso.toLowerCase()}`}
                      aria-hidden="true"
                    />

                    <span className="sai-country-option-name">{c.name}</span>

                    <span className="sai-country-option-code">{c.code}</span>
                  </button>
                ))}

                {filteredCountries.length === 0 && (
                  <div style={{ padding: 14, color: "#888" }}>
                    No country found.
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Phone number input */}
        <input
          className="sai-phone-input"
          type="tel"
          value={state.national}
          onChange={(e) => update(state.country, e.target.value)}
          inputMode="numeric"
          autoComplete="tel-national"
          maxLength={getMaxLength(state.country)}
          placeholder={state.country === "IN" ? "98765 43210" : "Mobile number"}
          aria-label="Mobile number"
        />
      </div>
    </>
  );
}
