import type { GameState } from '../types';

export class InvalidStateTransitionError extends Error {
  public readonly from: GameState;
  public readonly to: GameState;

  constructor(from: GameState, to: GameState) {
    super(`Invalid FSM transition from '${from}' to '${to}'.`);
    this.name = 'InvalidStateTransitionError';
    this.from = from;
    this.to = to;
  }
}

const ALLOWED_TRANSITIONS: Readonly<Record<GameState, readonly GameState[]>> = {
  MENU: ['READY', 'SCAN'],
  READY: ['SCAN', 'MENU'],
  SCAN: ['BLACKOUT_DRAW', 'PAUSED', 'MENU', 'REPLAY'],
  BLACKOUT_DRAW: ['SCAN', 'PEEK_FLASH', 'PLAYBACK', 'PAUSED', 'MENU'],
  PEEK_FLASH: ['BLACKOUT_DRAW', 'PAUSED', 'MENU'],
  PLAYBACK: ['ROOM_CLEAR', 'RUN_FAILED', 'PAUSED', 'MENU'],
  PAUSED: ['SCAN', 'BLACKOUT_DRAW', 'PEEK_FLASH', 'PLAYBACK', 'REPLAY', 'MENU'],
  ROOM_CLEAR: ['SCAN', 'RUN_VICTORY', 'REPLAY', 'MENU'],
  RUN_FAILED: ['SCAN', 'REPLAY', 'MENU'],
  RUN_VICTORY: ['SCAN', 'READY', 'MENU'],
  REPLAY: ['SCAN', 'MENU'],
};

const PAUSABLE_STATES: ReadonlySet<GameState> = new Set([
  'SCAN',
  'BLACKOUT_DRAW',
  'PEEK_FLASH',
  'PLAYBACK',
]);

export class GameFSM {
  private state: GameState;
  private resumeTarget: GameState | null = null;

  constructor(initialState: GameState = 'MENU') {
    this.state = initialState;
  }

  public getState(): GameState {
    return this.state;
  }

  public getResumeTarget(): GameState | null {
    return this.resumeTarget;
  }

  public canTransition(to: GameState): boolean {
    const allowed = ALLOWED_TRANSITIONS[this.state];
    return allowed.includes(to);
  }

  public transition(to: GameState): GameState {
    if (!this.canTransition(to)) {
      throw new InvalidStateTransitionError(this.state, to);
    }
    if (to !== 'PAUSED') {
      this.resumeTarget = null;
    }
    this.state = to;
    return this.state;
  }

  public canPause(): boolean {
    return PAUSABLE_STATES.has(this.state);
  }

  public pause(): GameState {
    if (!this.canPause()) {
      throw new InvalidStateTransitionError(this.state, 'PAUSED');
    }
    this.resumeTarget = this.state;
    this.state = 'PAUSED';
    return this.state;
  }

  public resume(): GameState {
    if (this.state !== 'PAUSED' || this.resumeTarget === null) {
      throw new InvalidStateTransitionError(this.state, this.resumeTarget ?? 'SCAN');
    }
    const target = this.resumeTarget;
    this.resumeTarget = null;
    this.state = target;
    return this.state;
  }

  public reset(to: GameState = 'MENU'): void {
    this.resumeTarget = null;
    this.state = to;
  }
}
