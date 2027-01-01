import React, { useState } from 'react';
import { Check, ChevronDown, ChevronUp, Trash2, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useFamily } from '../../context/FamilyContext';
import {
  findGroceryPrice,
  parsePriceCents,
  parsePriceLines
} from '../../../shared/groceryPrices.js';

export function formatPrice(cents, language) {
  return new Intl.NumberFormat(language || 'en-US', {
    style: 'currency',
    currency: 'USD'
  }).format(cents / 100);
}

function formatUnitPrice(price, language, t) {
  const amount = formatPrice(price.priceCents, language);
  if (price.unit === 'lb') return t('prices.perPound', { price: amount });
  return price.size ? `${amount} / ${price.size}` : amount;
}

// Explains where a price comes from, so an average never looks like a shelf price.
export function usePriceDescription() {
  const { t, i18n } = useTranslation('shopping');
  const { shoppingSettings } = useFamily();
  return price => {
    if (!price) return '';
    const unitPrice = formatUnitPrice(price, i18n.language, t);
    if (price.source === 'average') {
      const month = new Date(`${price.month}-15T12:00:00`).toLocaleDateString(
        i18n.language,
        { month: 'short', year: 'numeric' }
      );
      return t(
        price.area === 'west' ? 'prices.averageWest' : 'prices.averageUs',
        { price: unitPrice, month }
      );
    }
    return t('prices.savedAt', {
      price: unitPrice,
      store: shoppingSettings.storeName || t('prices.yourStore'),
      date: new Date(price.checkedAt).toLocaleDateString(i18n.language)
    });
  };
}

export function PriceEditor({ name, onClose }) {
  const { t } = useTranslation('shopping');
  const { groceryPrices, saveGroceryPrices } = useFamily();
  const current = findGroceryPrice(name, groceryPrices);
  const [value, setValue] = useState(
    current?.source === 'saved' ? (current.priceCents / 100).toFixed(2) : ''
  );
  const [unit, setUnit] = useState(current?.unit || 'each');
  const [saving, setSaving] = useState(false);
  const describe = usePriceDescription();
  const priceCents = parsePriceCents(value);

  const save = async event => {
    event.preventDefault();
    if (!priceCents || saving) return;
    setSaving(true);
    const saved = await saveGroceryPrices([{ name, priceCents, unit }]);
    setSaving(false);
    if (saved) onClose();
  };

  return (
    <form className="market-price-editor" onSubmit={save}>
      <strong>{t('prices.editTitle', { name })}</strong>
      <div>
        <input
          value={value}
          onChange={event => setValue(event.target.value)}
          inputMode="decimal"
          placeholder="3.48"
          aria-label={t('prices.priceLabel')}
          autoFocus
        />
        <select
          value={unit}
          onChange={event => setUnit(event.target.value)}
          aria-label={t('prices.unitLabel')}
        >
          <option value="each">{t('prices.unitEach')}</option>
          <option value="lb">{t('prices.unitPound')}</option>
        </select>
        <button type="submit" disabled={!priceCents || saving}>
          <Check size={17} /> {t('common:actions.save')}
        </button>
        <button
          type="button"
          className="quiet"
          onClick={onClose}
          aria-label={t('common:actions.close')}
        >
          <X size={17} />
        </button>
      </div>
      {current && <small>{describe(current)}</small>}
    </form>
  );
}

export function ShoppingOptions() {
  const { t } = useTranslation('shopping');
  const { shoppingSettings, updateShoppingSettings } = useFamily();
  const [storeName, setStoreName] = useState(shoppingSettings.storeName);
  const [busy, setBusy] = useState(false);

  const update = async changes => {
    if (busy) return;
    setBusy(true);
    await updateShoppingSettings(changes);
    setBusy(false);
  };

  return (
    <section className="market-options" aria-label={t('options.title')}>
      <h2>{t('options.title')}</h2>
      <label>
        <input
          type="checkbox"
          checked={shoppingSettings.bringEnabled}
          disabled={busy}
          onChange={event => update({ bringEnabled: event.target.checked })}
        />
        <span>
          <strong>{t('options.bringLabel')}</strong>
          <small>{t('options.bringHint')}</small>
        </span>
      </label>
      <label>
        <input
          type="checkbox"
          checked={shoppingSettings.priceEstimatesEnabled}
          disabled={busy}
          onChange={event =>
            update({ priceEstimatesEnabled: event.target.checked })
          }
        />
        <span>
          <strong>{t('options.pricesLabel')}</strong>
          <small>{t('options.pricesHint')}</small>
        </span>
      </label>
      {shoppingSettings.priceEstimatesEnabled && (
        <form
          onSubmit={event => {
            event.preventDefault();
            update({ storeName: storeName.trim() });
          }}
        >
          <input
            value={storeName}
            onChange={event => setStoreName(event.target.value)}
            placeholder={t('options.storePlaceholder')}
            aria-label={t('options.storeLabel')}
            maxLength={80}
          />
          <button
            type="submit"
            disabled={busy || storeName.trim() === shoppingSettings.storeName}
          >
            {t('common:actions.save')}
          </button>
        </form>
      )}
    </section>
  );
}

export function PriceBook() {
  const { t, i18n } = useTranslation('shopping');
  const { groceryPrices, saveGroceryPrices, deleteGroceryPrice } = useFamily();
  const [open, setOpen] = useState(false);
  const [lines, setLines] = useState('');
  const [rejected, setRejected] = useState([]);
  const [saving, setSaving] = useState(false);
  const describe = usePriceDescription();
  const sorted = [...groceryPrices].sort((left, right) =>
    left.name.localeCompare(right.name, i18n.language)
  );

  const addLines = async event => {
    event.preventDefault();
    if (saving) return;
    const parsed = parsePriceLines(lines);
    const batch = parsed.prices.slice(0, 200);
    if (batch.length) {
      setSaving(true);
      const saved = await saveGroceryPrices(batch);
      setSaving(false);
      if (!saved) return;
    }
    // Lines that were not understood stay in the box so they can be fixed.
    setRejected(parsed.rejected);
    setLines(parsed.rejected.join('\n'));
  };

  return (
    <section className="market-list-section market-price-book">
      <button
        type="button"
        className="market-recent-toggle"
        onClick={() => setOpen(value => !value)}
        aria-expanded={open}
      >
        <span>{t('prices.bookTitle', { count: groceryPrices.length })}</span>
        {open ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
      </button>
      {open && (
        <>
          <form onSubmit={addLines}>
            <label htmlFor="price-lines">{t('prices.bulkLabel')}</label>
            <textarea
              id="price-lines"
              rows={4}
              value={lines}
              onChange={event => setLines(event.target.value)}
              placeholder={'Milk 3.48\nBananas 0.58/lb'}
            />
            {rejected.length > 0 && (
              <p role="alert">
                {t('prices.bulkRejected', { count: rejected.length })}
              </p>
            )}
            <button type="submit" disabled={!lines.trim() || saving}>
              {t('prices.bulkSave')}
            </button>
          </form>
          <ul>
            {sorted.map(record => (
              <li key={record.id}>
                <span>
                  <strong>{record.name}</strong>
                  <small>{describe({ ...record, source: 'saved' })}</small>
                  {record.history?.[0] && (
                    <small>
                      {t('prices.before', {
                        price: formatUnitPrice(
                          record.history[0],
                          i18n.language,
                          t
                        )
                      })}
                    </small>
                  )}
                </span>
                <button
                  type="button"
                  onClick={() => deleteGroceryPrice(record.id)}
                  aria-label={t('prices.deleteAria', { name: record.name })}
                >
                  <Trash2 size={16} />
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
