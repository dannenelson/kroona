declare module '*.svg' {
    import React from 'react';
    import { SvgProps } from 'react-native-svg';
    /** accentColor: ersätter fyllningen #111111 i filen (`.svgrrc`, brief 91), t.ex. notispricken. */
    const content: React.FC<SvgProps & { accentColor?: string }>;
    export default content;
  }
