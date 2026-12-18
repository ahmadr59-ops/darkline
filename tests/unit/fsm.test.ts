import { describe, expect, it } from 'vitest';
import { GameFSM, InvalidStateTransitionError } from '../../src/core/fsm/game-fsm';

describe('GameFSM State Transitions', () => {
  it('follows the valid core gameplay transition flow', () => {
    const fsm = new GameFSM('MENU');
    expect(fsm.getState()).toBe('MENU');

    fsm.transition('READY');
    fsm.transition('SCAN');
    fsm.transition('BLACKOUT_DRAW');
    fsm.transition('PEEK_FLASH');
    fsm.transition('BLACKOUT_DRAW');
    fsm.transition('PLAYBACK');
    fsm.transition('ROOM_CLEAR');
    fsm.transition('RUN_VICTORY');
    expect(fsm.getState()).toBe('RUN_VICTORY');
  });

  it('rejects invalid transitions with InvalidStateTransitionError', () => {
    const fsm = new GameFSM('MENU');
    expect(() => fsm.transition('PLAYBACK')).toThrow(InvalidStateTransitionError);
    expect(() => fsm.transition('ROOM_CLEAR')).toThrow(InvalidStateTransitionError);

    fsm.transition('SCAN');
    expect(() => fsm.transition('ROOM_CLEAR')).toThrow(InvalidStateTransitionError);
  });

  it('pauses and resumes exact prior state only from pausable states', () => {
    const fsm = new GameFSM('MENU');
    expect(fsm.canPause()).toBe(false);
    expect(() => fsm.pause()).toThrow(InvalidStateTransitionError);

    fsm.transition('SCAN');
    expect(fsm.canPause()).toBe(true);
    fsm.pause();
    expect(fsm.getState()).toBe('PAUSED');
    expect(fsm.getResumeTarget()).toBe('SCAN');

    fsm.resume();
    expect(fsm.getState()).toBe('SCAN');
    expect(fsm.getResumeTarget()).toBeNull();

    fsm.transition('BLACKOUT_DRAW');
    fsm.pause();
    expect(fsm.resume()).toBe('BLACKOUT_DRAW');
  });
});
