describe('vinylToyFeature', () => {
  const original = process.env.REACT_APP_ENABLE_VINYL_TOY;

  afterEach(() => {
    if (original === undefined) {
      delete process.env.REACT_APP_ENABLE_VINYL_TOY;
    } else {
      process.env.REACT_APP_ENABLE_VINYL_TOY = original;
    }
    jest.resetModules();
  });

  it('is off unless REACT_APP_ENABLE_VINYL_TOY is exactly "true"', () => {
    process.env.REACT_APP_ENABLE_VINYL_TOY = undefined;
    jest.resetModules();
    expect(require('./vinylToyFeature').VINYL_TOY_UI_ENABLED).toBe(false);

    process.env.REACT_APP_ENABLE_VINYL_TOY = 'false';
    jest.resetModules();
    expect(require('./vinylToyFeature').VINYL_TOY_UI_ENABLED).toBe(false);

    process.env.REACT_APP_ENABLE_VINYL_TOY = 'true';
    jest.resetModules();
    expect(require('./vinylToyFeature').VINYL_TOY_UI_ENABLED).toBe(true);
  });
});