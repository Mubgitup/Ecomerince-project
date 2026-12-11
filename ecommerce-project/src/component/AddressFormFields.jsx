import { useState } from 'react';

export const emptyAddressDraft = {
  label: 'Home',
  recipientName: '',
  phone: '',
  country: '',
  region: '',
  city: '',
  area: '',
  street: '',
  building: '',
  houseNumber: '',
  landmark: '',
  deliveryInstructions: '',
  latitude: '',
  longitude: ''
};

const textFields = [
  ['recipientName', 'Recipient name', true],
  ['phone', 'Contact phone', true],
  ['country', 'Country', true],
  ['region', 'Region / state', false],
  ['city', 'City', true],
  ['area', 'Area / district', false],
  ['street', 'Street', true],
  ['building', 'Building', false],
  ['houseNumber', 'House / unit number', false],
  ['landmark', 'Landmark', false]
];

export function AddressFormFields({ draft, setDraft, compact = false, disabled = false }) {
  const [geoMessage, setGeoMessage] = useState('');
  const [locating, setLocating] = useState(false);

  function update(key, value) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  function useCurrentLocation() {
    setGeoMessage('');
    if (!navigator.geolocation) {
      setGeoMessage('This browser does not support location sharing. Enter the address manually.');
      return;
    }
    setLocating(true);
    setGeoMessage('Requesting permission…');
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude } = position.coords;
        setDraft((current) => ({
          ...current,
          latitude: latitude.toFixed(7),
          longitude: longitude.toFixed(7)
        }));
        setGeoMessage('Coordinates attached. The delivery destination is still the address you enter, not your shopping location.');
        setLocating(false);
      },
      (error) => {
        setGeoMessage(error.code === 1
          ? 'Location permission was denied. You can still enter the delivery address manually.'
          : 'Could not read your current location. You can still enter the delivery address manually.');
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  }

  return (
    <div className={`address-form-fields ${compact ? 'address-form-fields-compact' : ''}`}>
      <label className="address-form-field">
        Address label
        <input
          list="address-label-options"
          value={draft.label}
          disabled={disabled}
          onChange={(event) => update('label', event.target.value)}
          placeholder="Home, Workplace, School, Other"
        />
        <datalist id="address-label-options">
          <option value="Home" />
          <option value="Workplace" />
          <option value="School" />
          <option value="Other" />
        </datalist>
      </label>

      {textFields.map(([key, label, required]) => (
        <label className="address-form-field" key={key}>
          {label}
          <input
            value={draft[key] ?? ''}
            required={required}
            disabled={disabled}
            onChange={(event) => update(key, event.target.value)}
          />
        </label>
      ))}

      <label className="address-form-field address-form-field-full">
        Delivery instructions
        <textarea
          rows={compact ? 2 : 3}
          value={draft.deliveryInstructions ?? ''}
          disabled={disabled}
          onChange={(event) => update('deliveryInstructions', event.target.value)}
          placeholder="Gate code, floor, drop-off notes"
        />
      </label>

      <div className="address-form-field address-form-field-full address-location-panel">
        <div>
          <strong>Optional location coordinates</strong>
          <p className="address-geo-help">
            Share your current device location only if you want to attach coordinates to this destination.
            Permission is requested when you press the button. Your shopping location is never used automatically.
          </p>
        </div>
        <div className="address-location-actions">
          <button type="button" className="button-secondary" onClick={useCurrentLocation} disabled={disabled || locating}>
            {locating ? 'Reading location…' : 'Use my current location'}
          </button>
          {(draft.latitude !== '' || draft.longitude !== '') && (
            <button
              type="button"
              className="button-secondary"
              disabled={disabled}
              onClick={() => { update('latitude', ''); update('longitude', ''); setGeoMessage('Coordinates removed.'); }}
            >
              Remove coordinates
            </button>
          )}
        </div>
        <div className="address-coordinate-row">
          <label className="address-form-field">
            Latitude (optional)
            <input
              type="number"
              step="any"
              min="-90"
              max="90"
              value={draft.latitude ?? ''}
              disabled={disabled}
              onChange={(event) => update('latitude', event.target.value)}
            />
          </label>
          <label className="address-form-field">
            Longitude (optional)
            <input
              type="number"
              step="any"
              min="-180"
              max="180"
              value={draft.longitude ?? ''}
              disabled={disabled}
              onChange={(event) => update('longitude', event.target.value)}
            />
          </label>
        </div>
        {geoMessage && <p className="address-geo-message" role="status">{geoMessage}</p>}
      </div>
    </div>
  );
}
