import { LitElement, html, nothing } from 'lit'
import { EDITOR_TYPE } from './const'
import { language, localize } from './localize'
import type { StringKey } from './localize'
import { CAR_MODELS, DEFAULT_MODEL, carColors, defaultColor, isColorOf, modelName } from './models'
import type { CarModel } from './models'
import {
  BUTTON_ITEMS,
  BUTTONS_POSITIONS,
  CHARGE_ITEMS,
  CHARGE_LAYOUTS,
  DEFAULT_LOW_BATTERY_THRESHOLD,
  INFO_ITEMS,
} from './types'
import type { HomeAssistant, RenaultR5CardConfig } from './types'

const entity = (domain: string) => ({ entity: { domain } })

const ENTITIES = [
  { name: 'battery_entity', selector: entity('sensor') },
  { name: 'range_entity', selector: entity('sensor') },
  { name: 'mileage_entity', selector: entity('sensor') },
  { name: 'charging_entity', selector: entity('binary_sensor') },
  { name: 'plugged_entity', selector: entity('binary_sensor') },
  { name: 'charging_remaining_time_entity', selector: entity('sensor') },
  { name: 'hvac_entity', selector: entity('binary_sensor') },
  { name: 'last_update_entity', selector: { entity: { domain: 'sensor', device_class: 'timestamp' } } },
  { name: 'start_charge_entity', selector: entity('button') },
  { name: 'start_ac_entity', selector: entity('button') },
  { name: 'flash_lights_entity', selector: entity('button') },
  { name: 'horn_entity', selector: entity('button') },
]

const CHARGE_ENTITIES = [
  'charge_session_cost_entity',
  'charge_last_cost_entity',
  'charge_last_energy_entity',
  'charge_last_distance_entity',
  'charge_last_cost_per_100km_entity',
  'charge_last_consumption_entity',
  'charge_total_cost_entity',
].map((name) => ({ name, selector: entity('sensor') }))

export function buildSchema(hass?: HomeAssistant, model: CarModel = DEFAULT_MODEL) {
  const options = (prefix: string, values: readonly string[]) =>
    values.map((value) => ({
      value,
      label: localize(hass, `${prefix}.${value}` as StringKey),
    }))

  return [
    { name: 'name', selector: { text: {} } },
    {
      name: 'model',
      selector: { select: { mode: 'dropdown', options: options('model', CAR_MODELS) } },
    },
    {
      name: 'color',
      selector: { select: { mode: 'dropdown', options: options('color', carColors(model)) } },
    },
    {
      name: 'show_info',
      selector: { select: { multiple: true, options: options('info', INFO_ITEMS) } },
    },
    {
      name: 'show_buttons',
      selector: { select: { multiple: true, options: options('button', BUTTON_ITEMS) } },
    },
    {
      name: 'show_charge',
      selector: { select: { multiple: true, options: options('charge', CHARGE_ITEMS) } },
    },
    {
      name: 'charge_layout',
      selector: { select: { mode: 'dropdown', options: options('layout', CHARGE_LAYOUTS) } },
    },
    {
      name: 'buttons_position',
      selector: { select: { mode: 'dropdown', options: options('position', BUTTONS_POSITIONS) } },
    },
    {
      name: 'low_battery_threshold',
      selector: { number: { min: 0, max: 100, step: 1, mode: 'box', unit_of_measurement: '%' } },
    },
    {
      type: 'expandable',
      name: 'entities',
      title: localize(hass, 'editor.entities'),
      flatten: true,
      schema: ENTITIES,
    },
    {
      type: 'expandable',
      name: 'charge_entities',
      title: localize(hass, 'editor.charge_entities'),
      flatten: true,
      schema: CHARGE_ENTITIES,
    },
  ]
}

export class RenaultR5CardEditor extends LitElement {
  static properties = {
    hass: { attribute: false },
    _config: { state: true },
  }

  declare hass?: HomeAssistant
  declare _config?: RenaultR5CardConfig

  // Rebuilt only when the language or the model changes: ha-form re-renders
  // (and collapses the entities section) whenever it gets a new schema object.
  private _schema?: { key: string; schema: ReturnType<typeof buildSchema> }

  setConfig(config: RenaultR5CardConfig): void {
    this._config = config
  }

  private _getSchema(model: CarModel) {
    const key = `${language(this.hass)}|${model}`
    if (this._schema?.key !== key) {
      this._schema = { key, schema: buildSchema(this.hass, model) }
    }
    return this._schema.schema
  }

  private _valueChanged(ev: CustomEvent<{ value: RenaultR5CardConfig }>): void {
    ev.stopPropagation()
    this.dispatchEvent(
      new CustomEvent('config-changed', {
        detail: { config: withModel(this._config, ev.detail.value) },
        bubbles: true,
        composed: true,
      })
    )
  }

  protected render() {
    if (!this.hass || !this._config) return nothing
    // Unset options show their effective default in the form.
    const model = this._config.model ?? DEFAULT_MODEL
    const data = {
      model,
      color: defaultColor(model),
      show_info: [...INFO_ITEMS],
      show_buttons: [...BUTTON_ITEMS],
      show_charge: [...CHARGE_ITEMS],
      charge_layout: CHARGE_LAYOUTS[0],
      buttons_position: BUTTONS_POSITIONS[0],
      low_battery_threshold: DEFAULT_LOW_BATTERY_THRESHOLD,
      ...this._config,
    }
    return html`
      <ha-form
        .hass=${this.hass}
        .data=${data}
        .schema=${this._getSchema(model)}
        .computeLabel=${(field: { name: string }) =>
          localize(this.hass, `editor.${field.name}` as StringKey) ?? field.name}
        @value-changed=${this._valueChanged}
      ></ha-form>
    `
  }
}

// After a change of model, drops a colour the new model does not have, and
// renames a card still bearing the previous model's default name.
export function withModel(
  previous: RenaultR5CardConfig | undefined,
  config: RenaultR5CardConfig
): RenaultR5CardConfig {
  const before = previous?.model ?? DEFAULT_MODEL
  const after = config.model ?? DEFAULT_MODEL
  if (before === after) return config
  const next = { ...config }
  if (next.color !== undefined && !isColorOf(after, next.color)) delete next.color
  if (next.name === modelName(before)) next.name = modelName(after)
  return next
}

if (!customElements.get(EDITOR_TYPE)) {
  customElements.define(EDITOR_TYPE, RenaultR5CardEditor)
}
