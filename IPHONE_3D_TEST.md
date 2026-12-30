# Test the 3D view on an iPhone (Safari)

1. In the Codespace, run `npm start`, open the Ports tab and open the forwarded port in Safari.
2. Sign in and load a building.
3. Add `?quality=high` to the end of the address. Orbit the building. Look for a shadow on the ground and a sky reflection on the glass.
4. Try `?quality=medium`, then `?quality=low`, and compare smoothness.
5. Remove the parameter. "Auto" starts at medium on phones and steps down if frames are slow.
6. Note the phone model, iOS version, and what stuttered or looked wrong. Take screenshots.

Implemented: shadow mapping, PBR materials, environment map, quality tiers, fallbacks. Not verified on any phone yet.
