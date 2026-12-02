/**
 * Future vehicle connector. Nothing here talks to a car yet.
 * A later module registers a connector. The phone companion is the
 * intended bridge for CarPlay and Android Auto. Tesla would be its own connector.
 * Rose will not pretend a car is connected.
 */

export type VehicleCapability = 'voice' | 'navigation' | 'status'

export interface VehicleLink {
  id: string
  name: string
  via: 'api' | 'phone'
  capabilities: VehicleCapability[]
  /** Always false until a real connector is registered and signed in. */
  available: false
  note: string
}

export const VEHICLE_LINKS: VehicleLink[] = [
  {
    id: 'tesla',
    name: 'Tesla',
    via: 'api',
    capabilities: ['voice', 'navigation', 'status'],
    available: false,
    note: 'Later: a Tesla account connector for cabin voice, navigation, and charge or lock status. Not built.',
  },
  {
    id: 'carplay',
    name: 'Apple CarPlay',
    via: 'phone',
    capabilities: ['voice', 'navigation'],
    available: false,
    note: 'Later: the phone companion speaks as Rose while CarPlay is on the car screen. Rose does not join calls.',
  },
  {
    id: 'android-auto',
    name: 'Android Auto',
    via: 'phone',
    capabilities: ['voice', 'navigation'],
    available: false,
    note: 'Later: same phone bridge as CarPlay. Not built.',
  },
]

export interface VehicleStatus {
  label: string
  range?: string
  locked?: boolean
}

export interface VehicleConnector {
  id: string
  connect(secrets: Record<string, string>): Promise<void>
  speak(text: string): Promise<void>
  navigate(destination: string): Promise<void>
  status(): Promise<VehicleStatus>
}

const registry = new Map<string, VehicleConnector>()

export function registerVehicle(connector: VehicleConnector) {
  registry.set(connector.id, connector)
}

export function vehicleConnector(id: string): VehicleConnector | undefined {
  return registry.get(id)
}

export function vehicleSummary(): string {
  return 'No car is connected, sir. Tesla, CarPlay, and Android Auto are reserved slots. When one is real, it will show here. I will not invent a vehicle status.'
}
