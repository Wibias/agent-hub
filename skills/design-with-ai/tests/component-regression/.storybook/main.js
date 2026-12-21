import tailwind from '@tailwindcss/vite';

export default {
  stories: ['../src/*.stories.jsx'],
  framework: '@storybook/react-vite',
  addons: ['@storybook/addon-vitest', '@storybook/addon-a11y'],
  core: { disableTelemetry: true },
  async viteFinal(config) {
    config.plugins.push(tailwind());
    return config;
  },
};
