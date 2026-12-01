const messages = {
  SIMULATOR_NOT_CONFIGURED: 'Call config before this SDK method.',
  SIMULATOR_CAPABILITY_NOT_REQUESTED: 'This capability was not requested in config.',
  SIMULATOR_UNSUPPORTED_API: 'This API is explicitly unsupported in the simulator.',
  SIMULATOR_INVALID_INPUT: 'Invalid simulator input.',
  SIMULATOR_UNKNOWN_ENGAGEMENT: 'Unknown simulator engagement.',
  SIMULATOR_SCENARIO_REJECTION: 'Synthetic SDK scenario rejection.',
  SIMULATOR_CANCELLED: 'Simulator call cancelled by a lifecycle change.',
  SIMULATOR_DISPOSED: 'Simulator has been disposed.',
  SIMULATOR_CONFIG_IN_PROGRESS: 'Simulator configuration is already in progress.',
  SIMULATOR_LISTENER_ERROR: 'Simulator listener failed.',
} as const;
export type SimulatorErrorCode = keyof typeof messages;
export function isSimulatorErrorCode(value: unknown): value is SimulatorErrorCode {
  return typeof value === 'string' && Object.hasOwn(messages, value);
}
export class SimulatorError extends Error {
  readonly name = 'SimulatorError';
  constructor(readonly code: SimulatorErrorCode, readonly api: string) {
    super(messages[code]);
  }
  toJSON() { return { code: this.code, api: this.api, message: this.message }; }
}
