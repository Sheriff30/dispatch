import { screen, waitFor, within } from '@testing-library/angular';
import axe from 'axe-core';

import { DispatchApi, type Driver, type Order, type Run, type Tracked } from '@/core/dispatch.api';
import { LINA, renderApp } from '@testing/render-app';

const DRIVER: Driver = {
  id: 'd1',
  name: 'Omar',
  plate: 'VAN 1',
  colour: 2,
  token: 'secret',
  from: { x: 500, y: 350 },
  leftAt: null,
};
const order = (id: string, x: number, more: Partial<Order> = {}): Order => ({
  id,
  x,
  y: 350,
  number: Number(id),
  customer: `Customer ${id}`,
  address: 'Tower Street',
  note: '',
  parcels: 1,
  code: `c${id}`,
  driverId: null,
  position: 0,
  status: 'waiting',
  doneAt: null,
  ...more,
});
const fakeApi = () => {
  let orders = [
    order('1', 800, { driverId: 'd1', position: 1 }),
    order('2', 600, { driverId: 'd1', position: 2 }),
    order('3', 700),
  ];
  return {
    drivers: vi.fn(async () => [DRIVER]),
    orders: vi.fn(async () => orders),
    plan: vi.fn(async (driver: string, stops: string[]) => {
      orders = orders.map((each) =>
        stops.includes(each.id)
          ? { ...each, driverId: driver, position: stops.indexOf(each.id) + 1 }
          : { ...each, driverId: null, position: 0 },
      );
    }),
    sendOff: vi.fn(async () => undefined),
    run: vi.fn(async (): Promise<Run | null> => null),
    finish: vi.fn(async () => undefined),
    track: vi.fn(async (): Promise<Tracked | null> => null),
  };
};
const open = (path: string, api = fakeApi()) =>
  renderApp(path, { user: LINA, providers: [{ provide: DispatchApi, useValue: api }] });

describe('the map', () => {
  it('gives a driver the stops that are pressed, and puts them in the short order', async () => {
    const api = fakeApi();
    const { person, container } = await open('/app', api);
    expect(await screen.findByRole('heading', { name: '1 order without a driver' })).toBeTruthy();
    const { violations } = await axe.run(container, { rules: { 'color-contrast': { enabled: false } } });
    expect(violations.map(({ id, nodes }) => [id, nodes[0]?.html])).toEqual([]);

    await person.click(screen.getByRole('button', { name: /^Omar/ }));
    await person.click(screen.getByRole('button', { name: 'Order 3, Customer 3' }));
    expect(await screen.findByRole('heading', { name: 'Every order has a driver' })).toBeTruthy();
    expect(api.plan).toHaveBeenLastCalledWith('d1', ['1', '2', '3']);

    await person.click(await screen.findByRole('button', { name: /^Better order/ }));
    await waitFor(() => expect(api.plan).toHaveBeenLastCalledWith('d1', ['2', '3', '1']));
    await waitFor(() => expect(screen.queryByRole('button', { name: /^Better order/ })).toBeNull());
    await person.click(screen.getByRole('button', { name: 'Send off' }));
    expect(api.sendOff).toHaveBeenCalledWith('d1');
  });
});

describe('the driver’s page', () => {
  it('has the next door, and takes down what came of it', async () => {
    const api = fakeApi();
    const { x, y, ...rest } = order('1', 800, { status: 'on_way', address: '7 River Street' });
    api.run.mockResolvedValue({
      name: 'Omar',
      from: DRIVER.from,
      leftAt: new Date().toISOString(),
      stops: [{ ...rest, x, y }, order('2', 600, { status: 'on_way' })],
    });
    const { person } = await open('/drive/secret', api);
    const main = within(await screen.findByRole('main'));
    expect(await main.findByText('7 River Street')).toBeTruthy();
    await person.click(main.getByRole('button', { name: 'Nobody home' }));
    expect(api.finish).toHaveBeenCalledWith('secret', '1', false);
  });
});

describe('the customer’s page', () => {
  it('counts the stops before them', async () => {
    const api = fakeApi();
    api.track.mockResolvedValue({
      x: 900,
      y: 100,
      number: 4101,
      status: 'on_way',
      parcels: 1,
      doneAt: null,
      driver: 'Omar',
      from: DRIVER.from,
      leftAt: new Date().toISOString(),
      before: [
        { x: 600, y: 350 },
        { x: 700, y: 350 },
      ],
    });
    await open('/track/abc', api);
    expect(await screen.findByText('2 stops away')).toBeTruthy();
  });

  it('says so when the link leads nowhere', async () => {
    await open('/track/other');
    expect(await screen.findByText('No such order')).toBeTruthy();
  });
});
