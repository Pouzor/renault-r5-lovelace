import { describe, expect, it, vi } from 'vitest'
import '../renault-r5-card'
import { buildSchema, withModel } from '../editor'
import { CAR_MODELS, MODELS, carColors, carImage, modelFromDeviceModel } from '../models'
import { RenaultR5Card } from '../renault-r5-card'
import type { HomeAssistant, RenaultR5CardConfig } from '../types'

const TYPE = 'custom:renault-r5-card'

const CONFIG: RenaultR5CardConfig = {
  type: TYPE,
  battery_entity: 'sensor.r5_battery',
  range_entity: 'sensor.r5_battery_autonomy',
  mileage_entity: 'sensor.r5_mileage',
  charging_entity: 'binary_sensor.r5_charging',
  plugged_entity: 'binary_sensor.r5_plugged_in',
  charging_remaining_time_entity: 'sensor.r5_charging_remaining_time',
  hvac_entity: 'binary_sensor.r5_hvac',
  start_charge_entity: 'button.r5_start_charge',
  start_ac_entity: 'button.r5_start_air_conditioner',
  flash_lights_entity: 'button.r5_flash_lights',
  horn_entity: 'button.r5_sound_horn',
}

const STATES = {
  'sensor.r5_battery': '63',
  'sensor.r5_battery_autonomy': '248',
  'sensor.r5_mileage': '12345',
  'binary_sensor.r5_charging': 'on',
  'binary_sensor.r5_plugged_in': 'on',
  'binary_sensor.r5_hvac': 'off',
}

function makeHass(states: Record<string, string>, extra: Partial<HomeAssistant> = {}): HomeAssistant {
  return {
    states: Object.fromEntries(
      Object.entries(states).map(([entity_id, state]) => [
        entity_id,
        { entity_id, state, attributes: {} },
      ])
    ),
    callService: vi.fn().mockResolvedValue(undefined),
    ...extra,
  }
}

async function mount(hass: HomeAssistant, config = CONFIG): Promise<RenaultR5Card> {
  const card = document.createElement('renault-r5-card') as RenaultR5Card
  card.setConfig(config)
  card.hass = hass
  document.body.appendChild(card)
  await card.updateComplete
  return card
}

const items = (card: RenaultR5Card, attribute: string) =>
  [...card.shadowRoot!.querySelectorAll<HTMLElement>(`[data-${attribute}]`)].map(
    (el) => el.dataset[attribute]
  )

describe('renault-r5-card', () => {
  it('registers the element and the card picker entry', () => {
    expect(customElements.get('renault-r5-card')).toBeDefined()
    expect(window.customCards?.some((c) => c.type === 'renault-r5-card')).toBe(true)
  })

  it('rejects an unknown color or display item', () => {
    const card = document.createElement('renault-r5-card') as RenaultR5Card
    const invalid = (extra: object) => () =>
      card.setConfig({ type: TYPE, ...extra } as RenaultR5CardConfig)
    expect(invalid({ color: 'pink' })).toThrow(/color/)
    expect(invalid({ model: 'zoe' })).toThrow(/model/)
    // A colour of the other model.
    expect(invalid({ color: 'cloud_blue' })).toThrow(/color "cloud_blue" for model "r5"/)
    expect(invalid({ model: 'r4', color: 'pop_yellow' })).toThrow(/color "pop_yellow"/)
    expect(invalid({ model: 'r4', color: 'cloud_blue_black_roof' })).not.toThrow()
    expect(invalid({ show_info: ['speed'] })).toThrow(/show_info/)
    expect(invalid({ show_buttons: 'horn' })).toThrow(/show_buttons/)
    expect(invalid({ buttons_position: 'left' })).toThrow(/buttons_position/)
    expect(invalid({ low_battery_threshold: 120 })).toThrow(/low_battery_threshold/)
    expect(invalid({ low_battery_threshold: '20' })).toThrow(/low_battery_threshold/)
  })

  it('renders battery level, range and charging state', async () => {
    const card = await mount(makeHass(STATES))
    const root = card.shadowRoot!
    expect(root.querySelector('.battery')?.textContent).toBe('63%')
    expect(root.querySelector('[data-info="range"] .value')?.textContent).toContain('248')
    expect(root.querySelector('.chip.charging')?.textContent).toBe('Charging')
    expect(root.querySelector<HTMLElement>('.fill')?.style.width).toBe('63%')
  })

  it('renders hvac state and mileage', async () => {
    const card = await mount(makeHass(STATES))
    const root = card.shadowRoot!
    expect(root.querySelector('[data-info="hvac"] .value')?.textContent).toBe('Off')
    expect(root.querySelector('[data-info="mileage"] .value')?.textContent).toBe('12,345 km')
  })

  it('shows the plug state when the car is not charging', async () => {
    const plugged = await mount(makeHass({ ...STATES, 'binary_sensor.r5_charging': 'off' }))
    expect(plugged.shadowRoot!.querySelector('.chip')?.textContent).toBe('Plugged in')

    const unplugged = await mount(
      makeHass({ 'binary_sensor.r5_charging': 'off', 'binary_sensor.r5_plugged_in': 'off' })
    )
    expect(unplugged.shadowRoot!.querySelector('.chip')?.textContent).toBe('Unplugged')
  })

  it('shows the remaining charge time next to the charging chip', async () => {
    const TIME = 'sensor.r5_charging_remaining_time'
    const remaining = async (states: Record<string, string>, unit?: string) => {
      const hass = makeHass({ ...STATES, ...states })
      if (unit) hass.states[TIME]!.attributes.unit_of_measurement = unit
      const root = (await mount(hass)).shadowRoot!
      return root.querySelector('.chips .chip.remaining')?.textContent
    }

    expect(await remaining({ [TIME]: '85' })).toBe('1 h 25 min')
    expect(await remaining({ [TIME]: '45' }, 'min')).toBe('45 min')
    expect(await remaining({ [TIME]: '2' }, 'h')).toBe('2 h')
    expect(await remaining({})).toBeUndefined()
    expect(await remaining({ [TIME]: 'unavailable' })).toBeUndefined()
    expect(await remaining({ [TIME]: '0' })).toBeUndefined()
    expect(await remaining({ [TIME]: '85', 'binary_sensor.r5_charging': 'off' })).toBeUndefined()
  })

  it('shows placeholders when entities are unavailable', async () => {
    const card = await mount(
      makeHass({
        'sensor.r5_battery': 'unavailable',
        'sensor.r5_mileage': 'unknown',
        'binary_sensor.r5_charging': 'unavailable',
        'button.r5_sound_horn': 'unavailable',
        'button.r5_flash_lights': 'unknown',
      })
    )
    const root = card.shadowRoot!
    expect(root.querySelector('.battery')?.textContent).toBe('—')
    expect(root.querySelector('[data-info="mileage"] .value')?.textContent).toBe('—')
    expect(root.querySelector('[data-info="hvac"] .value')?.textContent).toBe('—')
    expect(root.querySelector('.chip')).toBeNull()
    expect(root.querySelector<HTMLButtonElement>('[data-button="horn"]')?.disabled).toBe(true)
    expect(root.querySelector<HTMLButtonElement>('[data-button="flash_lights"]')?.disabled).toBe(
      false
    )
  })

  it('shows the car in the configured color', async () => {
    const src = (card: RenaultR5Card) => card.shadowRoot!.querySelector('img.car')?.getAttribute('src')
    expect(src(await mount(makeHass(STATES)))).toBe(MODELS.r5.images.pop_yellow)
    expect(src(await mount(makeHass(STATES), { ...CONFIG, color: 'midnight_blue_black_roof' }))).toBe(
      MODELS.r5.images.midnight_blue_black_roof
    )
  })

  it('shows a Renault 4 in its default or configured color', async () => {
    const car = (card: RenaultR5Card) => card.shadowRoot!.querySelector('img.car')!
    const r4 = await mount(makeHass(STATES), { ...CONFIG, model: 'r4' })
    expect(car(r4).getAttribute('src')).toBe(MODELS.r4.images.hauts_de_france_green)
    expect(car(r4).getAttribute('alt')).toBe('Renault 4')
    expect(r4.shadowRoot!.querySelector('.name')?.textContent).toBe('Renault 4')

    const red = await mount(makeHass(STATES), { ...CONFIG, model: 'r4', color: 'carmine_red' })
    expect(car(red).getAttribute('src')).toBe(MODELS.r4.images.carmine_red)
    // Both models have a starry black paint, each with its own picture.
    expect(carImage('r4', 'starry_black')).not.toBe(carImage('r5', 'starry_black'))
  })

  it('has its own picture for every color of every model', () => {
    for (const model of CAR_MODELS) {
      for (const color of carColors(model)) {
        expect(carImage(model, color)).toMatch(new RegExp(`/cars/${model}/${color}\\.webp$`))
      }
    }
    expect(carColors('r5')).toHaveLength(11)
    expect(carColors('r4')).toHaveLength(13)
  })

  it('shows every info item and button by default', async () => {
    const card = await mount(makeHass(STATES))
    expect(items(card, 'info')).toEqual(['range', 'hvac', 'mileage'])
    expect(items(card, 'button')).toEqual(['start_charge', 'start_ac', 'flash_lights', 'horn'])
    expect(card.shadowRoot!.querySelector('.battery-row')).not.toBeNull()
    expect(card.shadowRoot!.querySelector('.chip')).not.toBeNull()
  })

  it('only shows the selected info items and buttons', async () => {
    const card = await mount(makeHass(STATES), {
      ...CONFIG,
      show_info: ['mileage'],
      show_buttons: ['horn', 'start_ac'],
    })
    expect(items(card, 'info')).toEqual(['mileage'])
    expect(items(card, 'button')).toEqual(['horn', 'start_ac'])
    expect(card.shadowRoot!.querySelector('.battery-row')).toBeNull()
    expect(card.shadowRoot!.querySelector('.chip')).toBeNull()
  })

  it('puts the buttons beside the car when buttons_position is right', async () => {
    const layout = async (extra: Partial<RenaultR5CardConfig>) => {
      const root = (await mount(makeHass(STATES), { ...CONFIG, ...extra })).shadowRoot!
      return {
        right: root.querySelector('ha-card')!.classList.contains('buttons-right'),
        // The buttons sit next to the car block, not inside it.
        sibling: root.querySelector('.content > .main + .actions') !== null,
      }
    }

    expect(await layout({})).toEqual({ right: false, sibling: true })
    expect(await layout({ buttons_position: 'bottom' })).toEqual({ right: false, sibling: true })
    expect(await layout({ buttons_position: 'right' })).toEqual({ right: true, sibling: true })
  })

  it('tucks small icon buttons under the car when buttons_position is compact', async () => {
    const root = (await mount(makeHass(STATES), { ...CONFIG, buttons_position: 'compact' }))
      .shadowRoot!
    expect(root.querySelector('ha-card')!.classList.contains('buttons-compact')).toBe(true)
    // Right below the picture, inside the car block, and nowhere else.
    expect(root.querySelector('.main > .car + .actions')).not.toBeNull()
    expect(root.querySelectorAll('.actions')).toHaveLength(1)
    expect(root.querySelector('[data-button="horn"]')?.getAttribute('aria-label')).toBe('Horn')
  })

  it('hides items whose entity is not configured', async () => {
    const card = await mount(makeHass(STATES), {
      type: TYPE,
      battery_entity: 'sensor.r5_battery',
      horn_entity: 'button.r5_sound_horn',
    })
    expect(items(card, 'info')).toEqual([])
    expect(items(card, 'button')).toEqual(['horn'])
    expect(card.shadowRoot!.querySelector('.tiles')).toBeNull()
  })

  it.each([
    ['start_charge', 'button.r5_start_charge'],
    ['start_ac', 'button.r5_start_air_conditioner'],
    ['flash_lights', 'button.r5_flash_lights'],
    ['horn', 'button.r5_sound_horn'],
  ])('presses the %s button entity', async (button, entity_id) => {
    const hass = makeHass(STATES)
    const card = await mount(hass)
    card.shadowRoot!.querySelector<HTMLButtonElement>(`[data-button="${button}"]`)!.click()
    expect(hass.callService).toHaveBeenCalledWith('button', 'press', { entity_id })
  })

  it('shows the press as pending, then as done', async () => {
    let resolve!: () => void
    const hass = makeHass(STATES, {
      callService: vi.fn(() => new Promise<void>((done) => (resolve = done))),
    })
    const card = await mount(hass)
    const button = card.shadowRoot!.querySelector<HTMLButtonElement>('[data-button="start_ac"]')!

    button.click()
    await card.updateComplete
    expect(button.classList.contains('pending')).toBe(true)
    expect(button.disabled).toBe(true)
    button.click()
    expect(hass.callService).toHaveBeenCalledTimes(1)

    resolve()
    await vi.waitFor(() => expect(button.classList.contains('done')).toBe(true))
    expect(button.disabled).toBe(false)
  })

  it('reports a failed press on the button and in a notification', async () => {
    const hass = makeHass(STATES, {
      callService: vi.fn().mockRejectedValue({ code: 'home_assistant_error', message: 'Timeout' }),
    })
    const card = await mount(hass)
    const notified = vi.fn()
    card.addEventListener('hass-notification', notified)
    const button = card.shadowRoot!.querySelector<HTMLButtonElement>('[data-button="horn"]')!

    button.click()
    await vi.waitFor(() => expect(button.classList.contains('error')).toBe(true))
    expect((notified.mock.calls[0][0] as CustomEvent).detail).toEqual({
      message: 'The action failed: Timeout',
    })
  })

  it('clears the outcome of a press after a while', async () => {
    vi.useFakeTimers()
    try {
      const card = await mount(makeHass(STATES))
      const button = card.shadowRoot!.querySelector<HTMLButtonElement>('[data-button="horn"]')!
      button.click()
      await vi.advanceTimersByTimeAsync(0)
      expect(button.className).toBe('done')
      await vi.advanceTimersByTimeAsync(3000)
      expect(button.className).toBe('')
    } finally {
      vi.useRealTimers()
    }
  })

  it('opens the more-info dialog of the entity that is tapped', async () => {
    const card = await mount(makeHass({ ...STATES, 'sensor.r5_charging_remaining_time': '85' }))
    const opened: string[] = []
    card.addEventListener('hass-more-info', (ev) =>
      opened.push((ev as CustomEvent<{ entityId: string }>).detail.entityId)
    )
    const root = card.shadowRoot!
    const tap = (selector: string) => root.querySelector<HTMLElement>(selector)!.click()

    tap('.battery-row')
    tap('[data-info="range"]')
    tap('[data-info="hvac"]')
    tap('[data-info="mileage"]')
    tap('.chip.charging')
    tap('.chip.remaining')
    root
      .querySelector('[data-info="range"]')!
      .dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))

    expect(opened).toEqual([
      'sensor.r5_battery',
      'sensor.r5_battery_autonomy',
      'binary_sensor.r5_hvac',
      'sensor.r5_mileage',
      'binary_sensor.r5_charging',
      'sensor.r5_charging_remaining_time',
      'sensor.r5_battery_autonomy',
    ])
  })

  it('opens the plug entity from the chip when the car is not charging', async () => {
    const card = await mount(makeHass({ ...STATES, 'binary_sensor.r5_charging': 'off' }))
    const opened = vi.fn()
    card.addEventListener('hass-more-info', opened)
    card.shadowRoot!.querySelector<HTMLElement>('.chip')!.click()
    expect((opened.mock.calls[0][0] as CustomEvent).detail).toEqual({
      entityId: 'binary_sensor.r5_plugged_in',
    })
  })

  it('tells how old the data is', async () => {
    const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString()
    const updated = async (
      hass: HomeAssistant,
      extra: Partial<RenaultR5CardConfig> = {}
    ): Promise<string | undefined> =>
      (await mount(hass, { ...CONFIG, ...extra })).shadowRoot!.querySelector('.updated')
        ?.textContent ?? undefined

    // Without a dedicated sensor: the latest update among the available entities.
    const hass = makeHass(STATES)
    hass.states['sensor.r5_battery']!.last_updated = ago(125)
    hass.states['sensor.r5_mileage']!.last_updated = ago(12)
    expect(await updated(hass)).toBe('Updated 12 minutes ago')
    expect(await updated(hass, { show_info: ['battery'] })).toBeUndefined()
    expect(await updated(makeHass(STATES))).toBeUndefined()

    // An entity that just went unavailable says nothing about the car.
    const stale = makeHass({ ...STATES, 'sensor.r5_mileage': 'unavailable' })
    stale.states['sensor.r5_battery']!.last_updated = ago(125)
    stale.states['sensor.r5_mileage']!.last_updated = ago(0)
    expect(await updated(stale)).toBe('Updated 2 hours ago')

    const LAST = 'sensor.r5_battery_last_activity'
    const sensor = (state: string, language = 'en') => {
      const withSensor = makeHass({ ...STATES, [LAST]: state }, { locale: { language } })
      withSensor.states['sensor.r5_battery']!.last_updated = ago(1)
      return updated(withSensor, { last_update_entity: LAST })
    }
    expect(await sensor(ago(0))).toBe('Updated just now')
    expect(await sensor(ago(3 * 1440))).toBe('Updated 3 days ago')
    expect(await sensor(ago(5), 'fr')).toBe('Mis à jour il y a 5 minutes')
    expect(await sensor('unavailable')).toBeUndefined()
  })

  it('opens the last update sensor when there is one', async () => {
    const LAST = 'sensor.r5_battery_last_activity'
    const card = await mount(makeHass({ ...STATES, [LAST]: new Date().toISOString() }), {
      ...CONFIG,
      last_update_entity: LAST,
    })
    const opened = vi.fn()
    card.addEventListener('hass-more-info', opened)
    card.shadowRoot!.querySelector<HTMLElement>('.updated')!.click()
    expect((opened.mock.calls[0][0] as CustomEvent).detail).toEqual({ entityId: LAST })
  })

  it('marks the battery as low at or below the threshold', async () => {
    const low = async (battery: string, extra: Partial<RenaultR5CardConfig> = {}) => {
      const hass = makeHass({ ...STATES, 'sensor.r5_battery': battery })
      const root = (await mount(hass, { ...CONFIG, ...extra })).shadowRoot!
      return root.querySelector('.bar')!.classList.contains('low')
    }

    expect(await low('20')).toBe(true)
    expect(await low('21')).toBe(false)
    expect(await low('30', { low_battery_threshold: 30 })).toBe(true)
    expect(await low('15', { low_battery_threshold: 10 })).toBe(false)
  })

  it('follows the Home Assistant language', async () => {
    const card = await mount(makeHass(STATES, { locale: { language: 'fr' } }))
    const root = card.shadowRoot!
    expect(root.querySelector('.chip')?.textContent).toBe('En charge')
    expect(root.querySelector('[data-info="range"] .label')?.textContent).toBe('Autonomie')
    expect(root.querySelector('[data-button="horn"] span')?.textContent).toBe('Klaxon')
  })
})

const CHARGE_CONFIG: RenaultR5CardConfig = {
  ...CONFIG,
  charge_session_cost_entity: 'sensor.recharge_ve_session_cost',
  charge_last_cost_entity: 'sensor.recharge_ve_last_session_cost',
  charge_last_energy_entity: 'sensor.recharge_ve_last_session_energy',
  charge_last_distance_entity: 'sensor.recharge_ve_last_session_distance',
  charge_last_cost_per_100km_entity: 'sensor.recharge_ve_last_session_cost_per_100km',
  charge_last_consumption_entity: 'sensor.recharge_ve_last_session_consumption',
  charge_total_cost_entity: 'sensor.recharge_ve_total_cost',
}

// EV Charge Cost sensors: [id, state, unit].
const CHARGE_SENSORS = [
  ['sensor.recharge_ve_session_cost', '2.157', 'EUR'],
  ['sensor.recharge_ve_last_session_cost', '6.3', 'EUR'],
  ['sensor.recharge_ve_last_session_energy', '28.437', 'kWh'],
  ['sensor.recharge_ve_last_session_distance', '183.4', 'km'],
  ['sensor.recharge_ve_last_session_cost_per_100km', '3.44', 'EUR/100 km'],
  ['sensor.recharge_ve_last_session_consumption', '15.51', 'kWh/100km'],
  ['sensor.recharge_ve_total_cost', '412.5', 'EUR'],
] as const

function chargeHass(overrides: Record<string, string> = {}, language = 'en'): HomeAssistant {
  const hass = makeHass(STATES, { locale: { language } })
  for (const [entity_id, state, unit] of CHARGE_SENSORS) {
    hass.states[entity_id] = {
      entity_id,
      state: overrides[entity_id] ?? state,
      attributes: { unit_of_measurement: unit },
    }
  }
  return hass
}

const chargeValues = (card: RenaultR5Card) =>
  Object.fromEntries(
    [...card.shadowRoot!.querySelectorAll<HTMLElement>('[data-charge]')].map((tile) => [
      tile.dataset.charge,
      tile.querySelector('.value')!.textContent!.replace(/\s/g, ' '),
    ])
  )

describe('charging costs (EV Charge Cost)', () => {
  it('shows the last charge figures, with the cost per 100 km', async () => {
    const card = await mount(chargeHass(), CHARGE_CONFIG)
    expect(chargeValues(card)).toEqual({
      last_cost: '€6.30',
      last_energy: '28.4 kWh',
      last_distance: '183 km',
      cost_per_100km: '€3.44/100 km',
      consumption: '15.5 kWh/100km',
      total_cost: '€412.50',
    })
  })

  it('formats the amounts in the Home Assistant language', async () => {
    const card = await mount(chargeHass({}, 'fr'), CHARGE_CONFIG)
    const values = chargeValues(card)
    expect(values.last_cost).toBe('6,30 €')
    expect(values.cost_per_100km).toBe('3,44 €/100 km')
    expect(card.shadowRoot!.querySelector('.charge .caption')?.textContent).toBe(
      'Dernière charge'
    )
  })

  it('packs the figures in one compact panel by default', async () => {
    const root = (await mount(chargeHass(), CHARGE_CONFIG)).shadowRoot!
    const charge = (selector: string) =>
      [...root.querySelectorAll<HTMLElement>(`${selector} [data-charge]`)].map(
        (el) => el.dataset.charge
      )
    expect(root.querySelector('.charge.compact')).not.toBeNull()
    expect(root.querySelector('.charge .tile')).toBeNull()
    expect(charge('.charge-last')).toEqual(['last_cost', 'last_energy', 'last_distance'])
    expect(root.querySelector('.charge-last .hero')?.getAttribute('data-charge')).toBe('last_cost')
    expect(charge('.charge-group.total')).toEqual(['total_cost'])
    expect(charge('.charge-ratios')).toEqual(['cost_per_100km', 'consumption'])
  })

  it('keeps one tile per figure, in order, with charge_layout tiles', async () => {
    const root = (
      await mount(chargeHass({}, 'fr'), {
        ...CHARGE_CONFIG,
        charge_layout: 'tiles',
        show_charge: ['total_cost', 'last_cost'],
      })
    ).shadowRoot!
    expect(root.querySelector('.charge.compact')).toBeNull()
    expect(
      [...root.querySelectorAll<HTMLElement>('.charge .tile')].map((el) => el.dataset.charge)
    ).toEqual(['total_cost', 'last_cost'])
    expect(root.querySelector('.charge .section-title')?.textContent).toBe('Coût des recharges')
  })

  it('rejects an unknown charge layout', () => {
    const card = document.createElement('renault-r5-card') as RenaultR5Card
    expect(() => card.setConfig({ ...CHARGE_CONFIG, charge_layout: 'list' } as never)).toThrow(
      /charge_layout/
    )
  })

  it('is hidden without any EV Charge Cost entity', async () => {
    const card = await mount(chargeHass())
    expect(card.shadowRoot!.querySelector('.charge')).toBeNull()
  })

  it('only shows the selected figures', async () => {
    const card = await mount(chargeHass(), {
      ...CHARGE_CONFIG,
      show_charge: ['cost_per_100km', 'last_cost'],
    })
    expect(items(card, 'charge')).toEqual(['last_cost', 'cost_per_100km'])
  })

  it('rejects an unknown charge item', () => {
    const card = document.createElement('renault-r5-card') as RenaultR5Card
    expect(() => card.setConfig({ ...CHARGE_CONFIG, show_charge: ['fuel'] } as never)).toThrow(
      /show_charge/
    )
  })

  it('shows a placeholder while a sensor has no value yet', async () => {
    const card = await mount(
      chargeHass({ 'sensor.recharge_ve_last_session_cost_per_100km': 'unknown' }),
      CHARGE_CONFIG
    )
    expect(chargeValues(card).cost_per_100km).toBe('—')
  })

  it('shows the cost of the charge in progress only while charging', async () => {
    const root = async (charging: string, cost = '2.157') => {
      const hass = chargeHass({ 'sensor.recharge_ve_session_cost': cost })
      hass.states['binary_sensor.r5_charging']!.state = charging
      return (await mount(hass, CHARGE_CONFIG)).shadowRoot!
    }
    const chip = (await root('on')).querySelector('.chip.session-cost')
    expect(chip?.textContent?.trim()).toBe('€2.16')
    expect((await root('off')).querySelector('.chip.session-cost')).toBeNull()
    // Nothing billed yet at the start of a session.
    expect((await root('on', '0')).querySelector('.chip.session-cost')).toBeNull()
  })

  it('opens the more-info dialog of a tapped figure', async () => {
    const card = await mount(chargeHass(), CHARGE_CONFIG)
    const opened = vi.fn()
    card.addEventListener('hass-more-info', (ev) => opened((ev as CustomEvent).detail.entityId))
    card.shadowRoot!.querySelector<HTMLElement>('[data-charge="cost_per_100km"]')!.click()
    expect(opened).toHaveBeenCalledWith('sensor.recharge_ve_last_session_cost_per_100km')
  })
})

describe('getStubConfig', () => {
  it('detects the entities of the renault integration whatever their ids', () => {
    const registry = [
      ['sensor.hm494xm_batterie', null, 'battery'],
      ['sensor.hm494xm_autonomie_de_la_batterie', 'battery_autonomy', 'distance'],
      ['sensor.hm494xm_kilometrage', 'mileage', 'distance'],
      ['sensor.hm494xm_temps_de_charge_restant', 'charging_remaining_time', 'duration'],
      ['number.hm494xm_niveau_de_charge_cible', 'charge_limit_target', 'battery'],
      ['binary_sensor.hm494xm_en_charge', null, 'battery_charging'],
      ['binary_sensor.hm494xm_prise', null, 'plug'],
      ['binary_sensor.hm494xm_cvc', 'hvac_status', undefined],
      ['sensor.hm494xm_derniere_activite', 'battery_last_activity', 'timestamp'],
      ['button.hm494xm_commencer_la_charge', 'start_charge', undefined],
      ['button.hm494xm_demarrer_la_climatisation', 'start_air_conditioner', undefined],
      ['button.hm494xm_faire_un_appel_de_phares', 'flash_lights', undefined],
      ['button.hm494xm_klaxonner', 'sound_horn', undefined],
    ] as const
    const hass: HomeAssistant = {
      states: Object.fromEntries(
        registry.map(([entity_id, , device_class]) => [
          entity_id,
          { entity_id, state: '1', attributes: { device_class } },
        ])
      ),
      entities: {
        'sensor.other_battery': { entity_id: 'sensor.other_battery', platform: 'zha' },
        ...Object.fromEntries(
          registry.map(([entity_id, translation_key]) => [
            entity_id,
            { entity_id, translation_key, platform: 'renault', device_id: 'car' },
          ])
        ),
      },
      callService: vi.fn(),
    }

    expect(RenaultR5Card.getStubConfig(hass)).toEqual({
      name: 'Renault 5',
      model: 'r5',
      color: 'pop_yellow',
      battery_entity: 'sensor.hm494xm_batterie',
      range_entity: 'sensor.hm494xm_autonomie_de_la_batterie',
      mileage_entity: 'sensor.hm494xm_kilometrage',
      charging_entity: 'binary_sensor.hm494xm_en_charge',
      plugged_entity: 'binary_sensor.hm494xm_prise',
      charging_remaining_time_entity: 'sensor.hm494xm_temps_de_charge_restant',
      hvac_entity: 'binary_sensor.hm494xm_cvc',
      last_update_entity: 'sensor.hm494xm_derniere_activite',
      start_charge_entity: 'button.hm494xm_commencer_la_charge',
      start_ac_entity: 'button.hm494xm_demarrer_la_climatisation',
      flash_lights_entity: 'button.hm494xm_faire_un_appel_de_phares',
      horn_entity: 'button.hm494xm_klaxonner',
    })
  })

  it('detects the sensors of EV Charge Cost whatever their ids', () => {
    const registry = [
      ['sensor.recharge_ve_cout_de_la_session', 'session_cost'],
      ['sensor.recharge_ve_cout_de_la_derniere_session', 'last_session_cost'],
      ['sensor.recharge_ve_energie_de_la_derniere_session', 'last_session_energy'],
      ['sensor.recharge_ve_distance', 'last_session_distance'],
      ['sensor.recharge_ve_cout_aux_100_km', 'last_session_cost_per_100km'],
      ['sensor.recharge_ve_consommation', 'last_session_consumption'],
      ['sensor.recharge_ve_cout_total', 'total_cost'],
      ['sensor.recharge_ve_prix_actuel', 'current_price'],
    ] as const
    const hass = makeHass({}, {
      entities: Object.fromEntries(
        registry.map(([entity_id, translation_key]) => [
          entity_id,
          { entity_id, translation_key, platform: 'ev_charge_cost', device_id: 'wallbox' },
        ])
      ),
    })

    expect(RenaultR5Card.getStubConfig(hass)).toMatchObject({
      battery_entity: 'sensor.r5_battery',
      charge_session_cost_entity: 'sensor.recharge_ve_cout_de_la_session',
      charge_last_cost_entity: 'sensor.recharge_ve_cout_de_la_derniere_session',
      charge_last_energy_entity: 'sensor.recharge_ve_energie_de_la_derniere_session',
      charge_last_distance_entity: 'sensor.recharge_ve_distance',
      charge_last_cost_per_100km_entity: 'sensor.recharge_ve_cout_aux_100_km',
      charge_last_consumption_entity: 'sensor.recharge_ve_consommation',
      charge_total_cost_entity: 'sensor.recharge_ve_cout_total',
    })
  })

  it('sets up a Renault 4 when the vehicle is one', () => {
    const hass = makeHass(
      { 'sensor.r4_batterie': '80' },
      {
        entities: {
          'sensor.r4_batterie': {
            entity_id: 'sensor.r4_batterie',
            platform: 'renault',
            device_id: 'car',
          },
        },
        devices: { car: { id: 'car', model: 'R4 E-TECH' } },
      }
    )
    expect(RenaultR5Card.getStubConfig(hass)).toMatchObject({
      name: 'Renault 4',
      model: 'r4',
      color: 'hauts_de_france_green',
    })
    // Unknown model: a Renault 5, as before.
    hass.devices!.car!.model = 'ZOE'
    expect(RenaultR5Card.getStubConfig(hass)).toMatchObject({ name: 'Renault 5', model: 'r5' })
  })

  it('falls back to the default ids without a renault vehicle', () => {
    expect(RenaultR5Card.getStubConfig(makeHass({})).battery_entity).toBe('sensor.r5_battery')
  })
})

describe('editor', () => {
  it('offers every color, info item and button', () => {
    const schema = buildSchema(makeHass({}, { locale: { language: 'fr' } }))
    const options = (name: string) =>
      (
        schema.find((field) => field.name === name) as {
          selector: { select: { options: Array<{ value: string; label: string }> } }
        }
      ).selector.select.options

    expect(options('model')).toEqual([
      { value: 'r5', label: 'Renault 5' },
      { value: 'r4', label: 'Renault 4' },
    ])
    expect(options('color').map((o) => o.value)).toEqual(carColors('r5'))
    expect(options('color')[0].label).toBe('Jaune pop')
    expect(options('show_info').map((o) => o.value)).toEqual([
      'battery',
      'range',
      'status',
      'hvac',
      'mileage',
      'updated',
    ])
    expect(options('show_buttons').map((o) => o.value)).toEqual([
      'start_charge',
      'start_ac',
      'flash_lights',
      'horn',
    ])
    expect(options('show_charge').map((o) => o.value)).toEqual([
      'last_cost',
      'last_energy',
      'last_distance',
      'cost_per_100km',
      'consumption',
      'total_cost',
    ])
    expect(options('show_charge')[3].label).toBe('Coût aux 100 km')
    expect(options('charge_layout')).toEqual([
      { value: 'compact', label: 'Compact' },
      { value: 'tiles', label: 'Tuiles' },
    ])
    expect(options('buttons_position')).toEqual([
      { value: 'bottom', label: 'Sous la voiture' },
      { value: 'right', label: 'À droite' },
      { value: 'compact', label: 'Petites icônes sous la voiture' },
    ])
    expect(schema.find((field) => field.name === 'low_battery_threshold')).toMatchObject({
      selector: { number: { min: 0, max: 100 } },
    })
  })
})

describe('editor model', () => {
  const colorOptions = (model: 'r4' | 'r5', language = 'fr') =>
    (
      buildSchema(makeHass({}, { locale: { language } }), model).find(
        (field) => field.name === 'color'
      ) as { selector: { select: { options: Array<{ value: string; label: string }> } } }
    ).selector.select.options

  it('offers the colors of the selected model', () => {
    expect(colorOptions('r4').map((o) => o.value)).toEqual(carColors('r4'))
    expect(colorOptions('r4')[1].label).toBe('Vert Hauts-de-France / toit noir')
    expect(colorOptions('r4', 'en')[2].label).toBe('Carmine red')
  })

  it('drops a color and a default name that do not fit the new model', () => {
    const r5 = { type: TYPE, name: 'Renault 5', color: 'pop_green' } as RenaultR5CardConfig
    expect(withModel(r5, { ...r5, model: 'r4' })).toEqual({ type: TYPE, name: 'Renault 4', model: 'r4' })
    // A shared colour and a custom name are kept.
    const mine = { type: TYPE, name: 'Titine', color: 'starry_black' } as RenaultR5CardConfig
    expect(withModel(mine, { ...mine, model: 'r4' })).toEqual({ ...mine, model: 'r4' })
    // Any other change leaves the config alone.
    expect(withModel(r5, { ...r5, name: 'Renault 4' })).toEqual({ ...r5, name: 'Renault 4' })
  })

  it('sends the adjusted config when the model is changed', async () => {
    const editor = document.createElement('renault-r5-card-editor') as HTMLElement & {
      hass: HomeAssistant
      setConfig(config: RenaultR5CardConfig): void
    }
    editor.hass = makeHass({})
    editor.setConfig({ type: TYPE, name: 'Renault 5', color: 'pop_yellow' })
    document.body.appendChild(editor)
    await (editor as unknown as { updateComplete: Promise<unknown> }).updateComplete

    const changed = vi.fn()
    editor.addEventListener('config-changed', (ev) => changed((ev as CustomEvent).detail.config))
    const form = editor.shadowRoot!.querySelector('ha-form')!
    expect((form as unknown as { data: { color: string } }).data.color).toBe('pop_yellow')
    form.dispatchEvent(
      new CustomEvent('value-changed', {
        detail: { value: { type: TYPE, name: 'Renault 5', color: 'pop_yellow', model: 'r4' } },
      })
    )
    expect(changed).toHaveBeenCalledWith({ type: TYPE, name: 'Renault 4', model: 'r4' })

    editor.setConfig({ type: TYPE, name: 'Renault 4', model: 'r4' })
    await (editor as unknown as { updateComplete: Promise<unknown> }).updateComplete
    const data = (form as unknown as { data: { color: string } }).data
    const schema = (form as unknown as { schema: Array<{ name: string; selector?: unknown }> }).schema
    expect(data.color).toBe('hauts_de_france_green')
    expect(JSON.stringify(schema.find((f) => f.name === 'color'))).toContain('glacier_white')
  })
})

describe('modelFromDeviceModel', () => {
  it.each([
    ['R4 E-TECH', 'r4'],
    ['R4 e-tech', 'r4'], // As reported by the renault integration for an R4.
    ['RENAULT 4 E-Tech électrique', 'r4'],
    ['R5 E-TECH ELECTRIC', 'r5'],
    ['Renault 5', 'r5'],
    ['ZOE', undefined],
    ['MEGANE E-TECH', undefined],
    ['R45', undefined],
    [null, undefined],
    [undefined, undefined],
  ])('%s → %s', (model, expected) => {
    expect(modelFromDeviceModel(model)).toBe(expected)
  })
})
