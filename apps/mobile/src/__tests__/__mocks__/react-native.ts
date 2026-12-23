import React from 'react';

type Props = Record<string, unknown> & { children?: React.ReactNode };

const createHostComponent = (name: string) => {
  const Component = ({ children, ...rest }: Props) => React.createElement(name, rest, children);
  Component.displayName = name;
  return Component;
};

export const View = createHostComponent('View');
export const Text = createHostComponent('Text');
export const ScrollView = createHostComponent('ScrollView');
export const SafeAreaView = createHostComponent('SafeAreaView');
export const Pressable = createHostComponent('Pressable');
export const StatusBar = createHostComponent('StatusBar');

export const StyleSheet = {
  create: <T extends Record<string, unknown>>(styles: T): T => styles,
};

export const AppRegistry = {
  registerComponent: jest.fn(),
};
