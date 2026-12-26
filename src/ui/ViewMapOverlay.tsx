import type { RunState } from '../game/run';
import { MapScreen } from './MapScreen';
import { Modal } from './Modal';

export function ViewMapOverlay({ run, onClose }: { run: RunState; onClose: () => void }) {
  return (
    <Modal className="overlay" label="Map" onClose={onClose} dismissOutside>
      <div className="overlay-panel view-map-panel">
        <div className="overlay-head">
          <h2>Map</h2>
          <button type="button" className="btn" onClick={onClose}>Close</button>
        </div>
        <MapScreen run={run} readOnly onChoose={() => {}} />
      </div>
    </Modal>
  );
}
