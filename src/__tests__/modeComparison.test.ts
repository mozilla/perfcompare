import { fftkde } from '../utils/kde.js';
import { compareModes, modeVerdict } from '../utils/modeComparison';

const base = [100, 102, 98, 101, 99, 103, 97, 100, 101, 99];
const slower = base.map((v) => v + 20);

describe('compareModes', () => {
  beforeEach(() => {
    (fftkde as jest.Mock).mockImplementation(
      jest.requireActual<typeof import('../utils/kde.js')>('../utils/kde.js')
        .fftkde,
    );
  });

  it('skips single-mode distributions by default', () => {
    expect(compareModes(base, slower, 0.5, undefined, true)).toBeNull();
  });

  it('compares single-mode distributions when includeSingleMode is set', () => {
    const blurb = compareModes(base, slower, 0.5, undefined, true, true);
    expect(blurb?.baseModes.peakLocs).toHaveLength(1);
    expect(blurb?.newModes.peakLocs).toHaveLength(1);
    expect(blurb?.pairs).toHaveLength(1);
    expect(blurb?.pairs[0].sig).toBe(true);
    expect(modeVerdict(blurb!, true).kind).toBe('regression');

    const higherIsBetter = compareModes(
      base,
      slower,
      0.5,
      undefined,
      false,
      true,
    );
    expect(modeVerdict(higherIsBetter!, false).kind).toBe('improvement');
  });
});
