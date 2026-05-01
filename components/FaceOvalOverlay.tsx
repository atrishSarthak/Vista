import React from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { Defs, Ellipse, Mask, Rect, Svg } from 'react-native-svg';

interface FaceOvalOverlayProps {
  /** faceHeightRatio.max from the country config — drives oval height */
  faceHeightRatio: number;
  /** Whether the face is roughly inside the oval (drives border color) */
  aligned?: boolean;
}

export function FaceOvalOverlay({ faceHeightRatio, aligned = false }: FaceOvalOverlayProps) {
  const { width, height } = useWindowDimensions();

  // Oval dimensions derived from the country's spec
  const ovalHeight = height * faceHeightRatio * 0.9;
  const ovalWidth = ovalHeight * 0.72; // typical head aspect ratio

  const cx = width / 2;
  const cy = height * 0.42; // center slightly above midpoint
  const rx = ovalWidth / 2;
  const ry = ovalHeight / 2;

  const strokeColor = aligned ? '#22C55E' : '#38BDF8';

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg width={width} height={height}>
        <Defs>
          <Mask id="ovalMask">
            {/* Full white rectangle = visible everywhere */}
            <Rect x={0} y={0} width={width} height={height} fill="white" />
            {/* Black ellipse = cutout (transparent in mask) */}
            <Ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="black" />
          </Mask>
        </Defs>

        {/* Dark overlay with cutout */}
        <Rect
          x={0}
          y={0}
          width={width}
          height={height}
          fill="rgba(0,0,0,0.45)"
          mask="url(#ovalMask)"
        />

        {/* Oval border */}
        <Ellipse
          cx={cx}
          cy={cy}
          rx={rx}
          ry={ry}
          fill="none"
          stroke={strokeColor}
          strokeWidth={2.5}
          strokeDasharray={aligned ? undefined : '8 5'}
        />
      </Svg>

      {/* Corner bracket markers */}
      <BracketMarker top={cy - ry - 12} left={cx - rx - 12} rotation={0} />
      <BracketMarker top={cy - ry - 12} left={cx + rx - 8} rotation={90} />
      <BracketMarker top={cy + ry - 8} left={cx - rx - 12} rotation={270} />
      <BracketMarker top={cy + ry - 8} left={cx + rx - 8} rotation={180} />
    </View>
  );
}

interface BracketProps {
  top: number;
  left: number;
  rotation: number;
}

function BracketMarker({ top, left, rotation }: BracketProps) {
  return (
    <View
      style={[
        styles.bracket,
        {
          top,
          left,
          transform: [{ rotate: `${rotation}deg` }],
        },
      ]}
    />
  );
}

const BRACKET = 18;
const THICKNESS = 2.5;

const styles = StyleSheet.create({
  bracket: {
    position: 'absolute',
    width: BRACKET,
    height: BRACKET,
    borderColor: '#38BDF8',
    borderTopWidth: THICKNESS,
    borderLeftWidth: THICKNESS,
    borderRightWidth: 0,
    borderBottomWidth: 0,
    borderRadius: 2,
  },
});
