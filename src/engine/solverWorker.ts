import { solvePosition, SolveOptions } from './solver';
import { GameState, SolverResult } from './types';

export interface WorkerSolveRequest {
  id: number;
  state: GameState;
  options?: SolveOptions;
}

export interface WorkerSolveResponse {
  id: number;
  result: SolverResult;
}

self.onmessage = (event: MessageEvent<WorkerSolveRequest>) => {
  const { id, state, options } = event.data;
  const result = solvePosition(state, options);
  const response: WorkerSolveResponse = { id, result };
  self.postMessage(response);
};
