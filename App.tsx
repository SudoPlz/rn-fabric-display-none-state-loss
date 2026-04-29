/**
 * Reproducer for: iOS Fabric REMOVE+DELETE on `display: none` destroys
 * host-component state set via Commands.
 *
 * Three taps to reproduce:
 *   1. "Set red"        → BoxView turns red (state set via Command).
 *   2. "Toggle display" → wrapper goes display:none, BoxView is destroyed.
 *   3. "Toggle display" → wrapper goes display:flex, BoxView is recreated
 *                         WHITE (default color). The red state is gone.
 *
 * The Command-set state has no prop-shape, so React's reconciler cannot
 * replay it on the new instance. The bug is that iOS Fabric treats
 * `display: none` as a destruction event rather than a hide event.
 */

import * as React from 'react';
import {Button, SafeAreaView, StyleSheet, Text, View} from 'react-native';
import BoxView, {Commands as BoxViewCommands} from './specs/BoxViewNativeComponent';

function App(): React.JSX.Element {
  const boxRef = React.useRef<React.ElementRef<typeof BoxView>>(null);
  const [hidden, setHidden] = React.useState(false);

  const setRed = () => {
    if (boxRef.current != null) {
      BoxViewCommands.setColor(boxRef.current, '#ff0000');
    }
  };

  const toggleDisplay = () => setHidden(h => !h);

  return (
    <SafeAreaView style={styles.root}>
      <Text style={styles.title}>iOS Fabric display:none → Command-state loss</Text>
      <Text style={styles.body}>
        1) Tap "Set red" — box turns red. {'\n'}
        2) Tap "Toggle display" off — box disappears. {'\n'}
        3) Tap "Toggle display" on — box reappears WHITE (state lost).
      </Text>

      <View style={styles.row}>
        <Button title="Set red" onPress={setRed} />
        <View style={styles.spacer} />
        <Button title="Toggle display" onPress={toggleDisplay} />
      </View>

      <View style={[styles.wrapper, {display: hidden ? 'none' : 'flex'}]}>
        <BoxView ref={boxRef} style={styles.box} />
      </View>

      <Text style={styles.footnote}>
        wrapper display: {hidden ? 'none' : 'flex'}
      </Text>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    padding: 16,
    backgroundColor: '#202020',
  },
  title: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 8,
  },
  body: {
    color: '#ddd',
    fontSize: 14,
    marginBottom: 16,
    lineHeight: 20,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  spacer: {
    width: 16,
  },
  wrapper: {
    flex: 1,
    borderWidth: 2,
    borderColor: '#666',
    borderStyle: 'dashed',
  },
  box: {
    flex: 1,
  },
  footnote: {
    color: '#888',
    fontSize: 12,
    marginTop: 8,
    textAlign: 'center',
  },
});

export default App;
