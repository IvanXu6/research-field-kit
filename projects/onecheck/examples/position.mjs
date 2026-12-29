import {Grid,preview} from './grid.mjs';

export default function exercise({initial,action}) {
  const grid = new Grid(initial);
  const ids = grid.perform(action);
  const payload = grid.prepare(ids, true); // A real stale-index defect, not a canned response.
  return {ids, submitted:preview(grid.rows,payload)};
}
