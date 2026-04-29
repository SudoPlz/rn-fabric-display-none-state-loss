import type {HostComponent, ViewProps} from 'react-native';
import type * as React from 'react';
import codegenNativeComponent from 'react-native/Libraries/Utilities/codegenNativeComponent';
import codegenNativeCommands from 'react-native/Libraries/Utilities/codegenNativeCommands';

// BoxView is intentionally minimal: no props beyond the standard ViewProps.
// All state is set via the imperative `setColor` Command — that is the point
// of this reproducer. State that is set via Commands has no prop-shaped
// representation, so React's reconciler cannot replay it on re-mount.
export interface BoxViewProps extends ViewProps {}

interface NativeCommands {
  // hex form: '#RRGGBB' (e.g. '#ff0000').
  setColor: (viewRef: React.ElementRef<HostComponent<BoxViewProps>>, hex: string) => void;
}

export const Commands: NativeCommands = codegenNativeCommands<NativeCommands>({
  supportedCommands: ['setColor'],
});

export default codegenNativeComponent<BoxViewProps>('BoxView') as HostComponent<BoxViewProps>;
