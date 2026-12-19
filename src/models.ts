import r4CarmineRed from './assets/cars/r4/carmine_red.webp'
import r4CarmineRedBlackRoof from './assets/cars/r4/carmine_red_black_roof.webp'
import r4CloudBlue from './assets/cars/r4/cloud_blue.webp'
import r4CloudBlueBlackRoof from './assets/cars/r4/cloud_blue_black_roof.webp'
import r4GlacierWhite from './assets/cars/r4/glacier_white.webp'
import r4GlacierWhiteBlackRoof from './assets/cars/r4/glacier_white_black_roof.webp'
import r4Green from './assets/cars/r4/hauts_de_france_green.webp'
import r4GreenBlackRoof from './assets/cars/r4/hauts_de_france_green_black_roof.webp'
import r4StarryBlack from './assets/cars/r4/starry_black.webp'
import r4TerracottaBrown from './assets/cars/r4/terracotta_brown.webp'
import r4TerracottaBrownBlackRoof from './assets/cars/r4/terracotta_brown_black_roof.webp'
import r4UrbanGrey from './assets/cars/r4/urban_grey.webp'
import r4UrbanGreyBlackRoof from './assets/cars/r4/urban_grey_black_roof.webp'
import r5MidnightBlue from './assets/cars/r5/midnight_blue.webp'
import r5MidnightBlueBlackRoof from './assets/cars/r5/midnight_blue_black_roof.webp'
import r5PearlWhite from './assets/cars/r5/pearl_white.webp'
import r5PearlWhiteBlackRoof from './assets/cars/r5/pearl_white_black_roof.webp'
import r5PopGreen from './assets/cars/r5/pop_green.webp'
import r5PopGreenBlackRoof from './assets/cars/r5/pop_green_black_roof.webp'
import r5PopYellow from './assets/cars/r5/pop_yellow.webp'
import r5PopYellowBlackRoof from './assets/cars/r5/pop_yellow_black_roof.webp'
import r5SlateGrey from './assets/cars/r5/slate_grey.webp'
import r5SlateGreyBlackRoof from './assets/cars/r5/slate_grey_black_roof.webp'
import r5StarryBlack from './assets/cars/r5/starry_black.webp'

// Body colours of each catalogue, in the order of the editor dropdown, with
// the default colour first. Neither model has a black-roof black paint.
export const MODELS = {
  r5: {
    name: 'Renault 5',
    images: {
      pop_yellow: r5PopYellow,
      pop_yellow_black_roof: r5PopYellowBlackRoof,
      pop_green: r5PopGreen,
      pop_green_black_roof: r5PopGreenBlackRoof,
      pearl_white: r5PearlWhite,
      pearl_white_black_roof: r5PearlWhiteBlackRoof,
      midnight_blue: r5MidnightBlue,
      midnight_blue_black_roof: r5MidnightBlueBlackRoof,
      slate_grey: r5SlateGrey,
      slate_grey_black_roof: r5SlateGreyBlackRoof,
      starry_black: r5StarryBlack,
    },
  },
  r4: {
    name: 'Renault 4',
    images: {
      hauts_de_france_green: r4Green,
      hauts_de_france_green_black_roof: r4GreenBlackRoof,
      carmine_red: r4CarmineRed,
      carmine_red_black_roof: r4CarmineRedBlackRoof,
      terracotta_brown: r4TerracottaBrown,
      terracotta_brown_black_roof: r4TerracottaBrownBlackRoof,
      cloud_blue: r4CloudBlue,
      cloud_blue_black_roof: r4CloudBlueBlackRoof,
      urban_grey: r4UrbanGrey,
      urban_grey_black_roof: r4UrbanGreyBlackRoof,
      glacier_white: r4GlacierWhite,
      glacier_white_black_roof: r4GlacierWhiteBlackRoof,
      starry_black: r4StarryBlack,
    },
  },
} as const

export type CarModel = keyof typeof MODELS
export type CarColor = {
  [M in CarModel]: keyof (typeof MODELS)[M]['images']
}[CarModel]

export const CAR_MODELS = Object.keys(MODELS) as CarModel[]
export const DEFAULT_MODEL: CarModel = 'r5'

const images = (model: CarModel): Record<string, string> => MODELS[model].images

export function isModel(value: unknown): value is CarModel {
  return typeof value === 'string' && Object.hasOwn(MODELS, value)
}

export function carColors(model: CarModel = DEFAULT_MODEL): CarColor[] {
  return Object.keys(images(model)) as CarColor[]
}

export function defaultColor(model: CarModel = DEFAULT_MODEL): CarColor {
  return carColors(model)[0]
}

export function isColorOf(model: CarModel, color: unknown): color is CarColor {
  return typeof color === 'string' && Object.hasOwn(images(model), color)
}

export function modelName(model: CarModel = DEFAULT_MODEL): string {
  return MODELS[model].name
}

// Picture of the car, in its default colour when `color` is not set.
export function carImage(model: CarModel = DEFAULT_MODEL, color?: CarColor): string {
  return images(model)[color ?? defaultColor(model)]
}

// Model of a vehicle from the model name the `renault` integration gives its
// device ("R5 E-TECH", "RENAULT 4 E-Tech électrique", "Renault 5"...).
export function modelFromDeviceModel(deviceModel?: string | null): CarModel | undefined {
  const match = deviceModel?.match(/\b(?:r|renault)\s*([45])\b/i)
  return match ? (`r${match[1]}` as CarModel) : undefined
}
