// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { MapArtBackdrop } from './tabletop-map-art-layer';
import { TabletopLayerScope } from './tabletop-layer-scope';
vi.hoisted(() => { Object.defineProperty(globalThis,'navigator',{value:{...globalThis.navigator,userAgent:'Node.js/26'},configurable:true}); });
vi.mock('firebase/auth', () => ({getAuth: () => ({currentUser:{getIdToken:async()=> 'fixture'}})}));
vi.mock('@/lib/tabletop-map-art-client', () => ({requestMapArt: vi.fn().mockRejectedValue(new Error('missing')),watchMapArt: vi.fn(async()=>()=>undefined)}));
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
it('shows a locked image in its ranked layer during loading and failure to a guest without controls', async ()=>{
  const inventory = [{kind:'image' as const,id:'broken'},{kind:'participant' as const,id:'token'}];
  vi.stubGlobal('fetch',vi.fn().mockResolvedValue(Response.json({order:inventory,version:1})));
  const {container} = render(<TabletopLayerScope tableId="board" version={1} inventory={inventory} isGm={false} overlay={null}>
    <MapArtBackdrop tableId="board" view={{originX:0,originY:0,cellSize:30}} snapshot={{data:{id:'broken',width:200,height:100,positionLocked:true}}} />
  </TabletopLayerScope>);
  const verify = () => {
    const placeholder=container.querySelector<HTMLElement>('[data-map-art-image-state]')!;
    expect(placeholder).not.toBeNull();
    const plane=placeholder.closest<HTMLElement>('[style*="z-index"]');
    expect(plane?.style.zIndex).toBe('2');
    expect(screen.getByLabelText(/posição travada/i)).toBeTruthy();
    expect(screen.queryByRole('button',{name:/opções da imagem/i})).toBeNull();
  };
  verify();
  await waitFor(()=>expect(container.querySelector('[data-map-art-image-state="error"]')).not.toBeNull(),{timeout:5000});
  verify();
});
