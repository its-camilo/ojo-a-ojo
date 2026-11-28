import * as THREE from 'three';
import { createButtonRow } from './uiLayout.js';
import { clearGroup } from './clearGroup.js';
import { enableSharedStereoLayers } from '../rendering/stereoLayers.js';
import { buildCollineatedRoom, syncRoomWorldUniforms } from './amesBuild.js';
import { disposeObject3D } from '../rendering/sceneDispose.js';

export class Module3Ames {
  constructor(stereo, _monoRound, onComplete) {
    this.stereo = stereo;
    this.onComplete = onComplete;
    this.group = new THREE.Group();
    this._buildRoom();
  }

  _buildRoom() {
    this._room = buildCollineatedRoom();
    this.group.add(this._room);

    this.ui = new THREE.Group();
    this._buildPromptButtons();
    enableSharedStereoLayers(this.ui);
    this.group.add(this.ui);
    this.stereo.setMono(false);
  }

  _buildPromptButtons() {
    clearGroup(this.ui);
    createButtonRow(
      [
        { label: 'Izquierda\n(fig. roja más grande)', onSelect: () => this._answer('left') },
        { label: 'Derecha\n(fig. azul más grande)', onSelect: () => this._answer('right') },
        { label: 'Iguales\n(mismo tamaño)', onSelect: () => this._answer('equal') },
      ],
      { preset: 'ames' }
    ).forEach((b) => this.ui.add(b));
  }

  _answer(choice) {
    const interpretation =
      'Cuarto con colineación proyectiva (Ittelson, 1952): compare si la estereopsis atenúa la ilusión de escala.';
    this.onComplete({
      moduleId: 'ames',
      title: 'Cuarto de Ames 3D',
      stereoJudgment: choice,
      judgment: choice,
      partial: false,
      singleShot: true,
      interpretation,
    });
  }

  mount() {
    this.stereo.scene.background = new THREE.Color(0xd8d0c8);
    this.stereo.scene.environment = null;
    this.stereo.renderer.toneMappingExposure = 1.12;
    this.stereo.addToScene(this.group);
    if (this._room) syncRoomWorldUniforms(this._room);
    this.stereo.setMono(false);
  }

  unmount() {
    this.stereo.removeFromScene(this.group);
    disposeObject3D(this.group);
    this.group = new THREE.Group();
    this._room = null;
    this.ui = null;
  }

  getInteractables() {
    return this.ui.children;
  }

  onGazeSelect(mesh) {
    mesh.userData.onSelect?.();
  }

  completeForE2e() {
    this._answer('equal');
  }
}