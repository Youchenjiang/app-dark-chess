/**
 * Emblem - Two horses and a die, for the menu
 */

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { EMBLEM_INSIDE, EmblemBoard } from '../../components/EmblemBoard';
import { FACTION_INK } from '../../ui/theme';
import { Die } from './Die';
import { Horse } from './Horse';

export const Emblem: React.FC<{ size: number }> = ({ size: outside }) => {
  const size = outside * EMBLEM_INSIDE * 0.9;
  return (
    <EmblemBoard size={outside}>
      <View style={{ width: size, height: size }}>
        <View style={[styles.part, { left: size * 0.4, top: 0 }]}>
          <Horse color="black" size={size * 0.58} />
        </View>
        <View style={[styles.part, { left: 0, top: size * 0.16 }]}>
          <Horse color="red" size={size * 0.64} />
        </View>
        <View style={[styles.part, styles.die, { left: size * 0.55, top: size * 0.56 }]}>
          <Die value={5} size={size * 0.4} ink={FACTION_INK.red} />
        </View>
      </View>
    </EmblemBoard>
  );
};

const styles = StyleSheet.create({
  part: { position: 'absolute' },
  die: { transform: [{ rotate: '12deg' }] },
});
