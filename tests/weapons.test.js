import test from 'node:test';
import assert from 'node:assert/strict';
import { makeWeapons, setPersonWeapon } from '../src/game/actors.js';

test('each equipped firearm has a visible model and fists hide the models', () => {
  const holder=makeWeapons();
  for(let selection=0;selection<=3;selection++) {
    setPersonWeapon(holder,selection);
    assert.deepEqual(holder.userData.weapons.map(weapon=>weapon.visible), [1,2,3].map(index=>index===selection));
  }
});
