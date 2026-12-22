/* The five worlds. Every y is the height of a top surface; levels run towards -z. */
(function (root) {
'use strict';
const levels = [];

/* 1. Picnic Meadow: moving, boosting, pushing, catapulting */
levels.push({
  id: 'meadow', name: 'Picnic meadow', line: 'Someone left the picnic out. The first piece of the music box is past the hill.', killY: -1.1, theme: 'meadow', powers: null,
  build(B) {
    B.view(9, -3.5, 'low'); B.view(-48.5, -66, 'side'); B.view(-67, -82.5, 'wide'); B.view(-82.5, -98, 'top'); B.view(-100.5, -113, 'finale', { share: true });
    B.box(0, 0, 14, 14, 0, 4, 'grass'); B.checkpoint(0, 4, 0, 8, 4);
    B.hint(0, 3, 4, 'Move with {move}. Press {jump} to jump, and again in the air for a second hop.');
    B.hint(0, -5, 3, 'Hop along the stumps. Your shadow shows where you will land.');
    B.cyl(-2, -9.6, 1.3, 0.2, 3, 'stump'); B.cyl(1.4, -12.8, 1.3, 0.5, 3, 'stump'); B.cyl(-1, -16, 1.3, 0.4, 3, 'stump');
    B.coin(1.4, 1.4, -12.8); B.coin(6, 0.8, -4);
    // two pads, one gate
    B.box(0, -28.5, 16, 21, 0, 4, 'grass'); B.checkpoint(0, -20.5, 0, 14, 3);
    B.plate(-5, -25, 0, 'a'); B.plate(5, -25, 0, 'b');
    B.hint(0, -24, 5, 'One of you on each pad opens the gate.');
    B.box(-5.25, -30, 5.5, 0.6, 5, 5, 'fence'); B.box(5.25, -30, 5.5, 0.6, 5, 5, 'fence');
    B.mover(B.box(0, -30, 5, 0.5, 5, 5, 'gate'), { mode: 'signal', sig: ['a', 'b'], latch: true, key: 'gate', b: [0, -0.2, -30], speed: 4 });
    // boost up a wall, then send the lift down
    B.box(0, -52, 16, 26, 3.2, 7, 'grass'); B.checkpoint(-3, -34, 0, 9, 5);
    B.hint(-1, -36, 4.5, 'Too high for one. Stand on your partner\'s head, then double jump.');
    B.plate(0, -42, 3.2, 'lift');
    B.hint(0, -42, 3, 'Once your partner is on the lift, stand here to raise it.');
    B.mover(B.box(6, -37.4, 3, 3, 0.12, 0.5, 'lift'), { mode: 'signal', sig: 'lift', b: [6, 3.2, -37.4], speed: 2.2 });
    B.coin(-6.5, 4, -41);
    // the crate that needs two
    B.checkpoint(0, -46, 3.2, 14, 3);
    B.crate(0, -52, 2.2, 3.2, { weight: 2, axis: 'z', look: 'melon' });
    B.hint(0, -49.5, 4, 'This one is heavy. Push it together, all the way to the cliff.');
    B.box(0, -76, 18, 22, 7.2, 11, 'grass'); B.checkpoint(0, -67.5, 7.2, 14, 3);
    // seesaw catapult
    B.seesaw(0, -74, 9, 2.4, 8.36);
    B.box(8, -68, 2.6, 2.6, 8.9, 1.7, 'block'); B.box(8, -71, 2.6, 2.6, 10.6, 3.4, 'block'); B.box(8, -74.4, 2.6, 3, 12.2, 5, 'block');
    B.hint(-3.5, -72, 3.5, 'Stand on this end. Your partner jumps from the tower onto the other end, and up you go. Steer left!');
    B.hint(8, -73, 2.6, 'Jump down onto the raised end of the seesaw.');
    B.box(-9.5, -76, 6, 14, 12.8, 16, 'grass'); B.checkpoint(-9.5, -80, 12.8, 5, 4);
    B.plate(-9.5, -76, 12.8, 'lift2', { r: 1.1 });
    B.mover(B.box(-5, -84.5, 3, 3, 7.32, 0.5, 'lift'), { mode: 'signal', sig: 'lift2', latch: true, key: 'lift2', b: [-5, 12.8, -84.5], speed: 2.5, rider: true });
    B.hint(-9.5, -76, 3, 'Up here! This pad switches on the lift for your partner.');
    B.hint(-5, -84.5, 3, 'Ride the lift up to your partner.');
    B.coin(-11.5, 13.6, -71);
    // ladybird taxi to the hilltop
    B.mover(B.disc(-9, -86.5, 1.6, 12.8, 'ladybug'), { a: [-9, 12.8, -86.5], b: [-1, 12.8, -86.5], period: 8 });
    B.mover(B.disc(-1, -91, 1.6, 13, 'ladybug'), { a: [3, 13, -91], b: [-5, 13, -91], period: 8 });
    B.mover(B.disc(3, -95.5, 1.6, 13.2, 'ladybug'), { a: [-3, 13.2, -95.5], b: [3, 13.2, -95.5], period: 8 });
    B.hint(-9, -81, 3, 'Ladybird taxis. Hop on, ride, hop off.');
    B.coin(-1, 14.4, -91);
    B.box(0, -105, 12, 14, 13, 17, 'grass'); B.checkpoint(0, -99.5, 13, 10, 3);
    B.coin(5, 13.8, -109);
    B.exit(0, 13, -106); B.hint(0, -104, 4, 'Stand in the ring together.');
  },
});

/* 2. Cocoa Kitchen: Button freezes, Bean melts */
levels.push({
  id: 'kitchen', name: 'Cocoa kitchen', line: 'Button\'s breath is frosty. Bean\'s is warm as an oven. The river is hot chocolate.', killY: -0.9, theme: 'kitchen', powers: 'cocoa',
  build(B) {
    B.view(-41.6, -53.4, 'top', { share: true }); B.view(-53.4, -61, 'side'); B.view(-72.4, -86, 'side', { yaw: 1.1, el: 0.36, far: 12 }); B.view(-89, -103.5, 'top', { share: true }); B.view(-120.5, -132, 'finale', { share: true });
    B.box(0, 0, 13, 13, 0, 4, 'wafer'); B.checkpoint(0, 4, 0, 8, 4);
    B.hint(0, -4, 4.5, 'Hold {power} to blow frost. Freeze stepping stones in the chocolate, then go together.', 'Your warm breath ({power}) would only melt these. Follow Button over the ice.');
    [[0, -9], [-2.4, -12.2], [0.4, -15.5], [2.8, -18.7], [0.2, -21.8], [-1.8, -25]].forEach(([x, z]) => B.floe(x, z, 1.35, -0.1));
    B.coin(0.4, 0.9, -15.5); B.coin(5.4, 0.8, -1);
    // sugar-ice walls and hot plates
    B.box(0, -44, 14, 32, 0, 4, 'tile'); B.checkpoint(0, -30, 0, 12, 3);
    B.box(-4.75, -36, 4.5, 1.6, 5, 5, 'cookie'); B.box(4.75, -36, 4.5, 1.6, 5, 5, 'cookie');
    B.icewall(0, -36, 5, 1.4, 4.6, 4.6);
    B.hint(0, -33, 4, 'A wall of sugar ice. Frost will not help here.', 'Hold {power} to breathe warm air on the sugar ice.');
    B.checkpoint(0, -39.5, 0, 12, 3);
    B.burner(0, -47.5, 14, 11, 0);
    B.hint(0, -40.5, 3.5, 'The stove is on! Cool it with {power}, then run across together.', 'The stove is on! Wait for Button to cool it.');
    B.coin(-5.6, 0.8, -47);
    // marshmallow trampoline
    B.checkpoint(0, -54.6, 0, 12, 3);
    B.mallow(0, -57.4, 1.6, 0, 0.4, 1.15, { v: 17 });
    B.hint(0, -55, 3.5, 'Bean can puff this marshmallow into a trampoline.', 'Warm the marshmallow with {power} and it puffs into a trampoline.');
    B.box(0, -66.5, 14, 13, 5.2, 9, 'cookie'); B.checkpoint(0, -62, 5.2, 12, 3);
    B.coin(0, 9.6, -57.4);
    // tall marshmallows that sag unless they are frozen
    B.hint(0, -71, 4, 'Bean puffs them up, then your frost ({power}) keeps them tall and firm.', 'Puff them up with {power}. They sag fast, so Button must freeze them.');
    B.mallow(0, -77.5, 1.7, 0.4, 0.6, 4.6, { hold: 1.6, v: 9 }); B.mallow(-1.5, -83, 1.7, 0.4, 0.6, 4.6, { hold: 1.6, v: 9 });
    B.cyl(0, -77.5, 1.9, 0.4, 3, 'cup'); B.cyl(-1.5, -83, 1.9, 0.4, 3, 'cup');
    // whisk plate
    B.box(0, -96, 16, 20, 5.2, 9, 'cookie'); B.checkpoint(0, -87.6, 5.2, 12, 3);
    B.sweeper(0, -95, 6.6, 5.45, 1.5, { arms: 2, look: 'whisk' });
    B.hint(0, -89, 3, 'Whisk! Jump over the arms as they come round.');
    B.coin(5.5, 6, -95);
    // hot and cold at the same moment
    B.box(0, -114, 16, 10, 5.2, 9, 'tile'); B.box(0, -107.5, 5, 4, 5.2, 0.8, 'cookie'); B.checkpoint(0, -111, 5.2, 14, 3);
    B.dial('cold', -6, 5.2, -115, 'cold', { hold: 5 }); B.dial('heat', 6, 5.2, -115, 'hot', { hold: 5 });
    B.hint(0, -112, 7, 'Freeze the ice cream while Bean heats the cocoa. Both at once!', 'Heat the cocoa while Button freezes the ice cream. Both at once!');
    B.box(-5.25, -118.4, 5.5, 0.8, 11, 6, 'cookie'); B.box(5.25, -118.4, 5.5, 0.8, 11, 6, 'cookie');
    B.mover(B.box(0, -118.4, 5, 0.7, 11, 5.8, 'gate'), { mode: 'signal', sig: ['cold', 'hot'], latch: true, key: 'oven', b: [0, 5, -118.4], speed: 4 });
    B.box(0, -125, 14, 12, 5.2, 9, 'cake'); B.checkpoint(0, -121, 5.2, 12, 3); B.coin(-5, 6, -127);
    B.exit(0, 5.2, -126);
  },
});

/* 3. Toy Box: Button pulls metal, Bean pushes it */
levels.push({
  id: 'toybox', name: 'Toy box', line: 'Button\'s magnet pulls. Bean\'s magnet pushes. Metal toys do as they are told.', killY: -9, theme: 'toybox', powers: 'magnet',
  build(B) {
    B.view(-6.2, -23.8, 'side'); B.view(-44.4, -58, 'top', { share: true }); B.view(-62.4, -75, 'wide', { el: 0.72 }); B.view(-77.6, -95, 'top', { at: [0, 6, -86.5], el: 1.12, far: 19.5, share: true }); B.view(-101, -112, 'low', { far: 8.5 }); B.view(-117.5, -127, 'finale', { share: true });
    B.box(0, 0, 13, 13, 0, 3, 'block'); B.checkpoint(0, 4, 0, 8, 4);
    B.rail(B.box(0, -8.2, 3.2, 3.2, 0, 0.9, 'metal'), 'z', -22.2);
    B.hint(0, -4.5, 4, 'Ride the metal block first. Bean will push you across.', 'Hold {power} to push metal away. Send Button across, then let go and it rolls back.');
    B.box(0, -31.9, 14, 16, 0, 3, 'block'); B.checkpoint(0, -26, 0, 12, 3);
    B.hint(0, -26, 4, 'Now hold {power} to pull the block, with Bean on it.', 'Your ride has arrived.');
    B.coin(3.6, 0.8, -15); B.coin(-6, 0.8, -37);
    // the same trick, standing up
    B.rail(B.box(0, -38, 3, 3, 1.3, 0.8, 'metal'), 'y', 6);
    B.hint(0, -35, 3.5, 'Hop on the block and let Bean push you up. Then pull Bean up from the top.', 'Stand beside the block and push it up with {power}. Then it is your turn to ride.');
    B.box(0, -50.6, 14, 22, 6, 9, 'block2'); B.checkpoint(0, -42, 6, 12, 3.5);
    // conveyor belts and train cars
    B.box(0, -46.5, 14, 3.4, 6.05, 0.2, 'belt', { conv: [-4, 0] }); B.box(0, -51, 14, 3.4, 6.05, 0.2, 'belt', { conv: [4, 0] }); B.box(0, -55.5, 14, 3.4, 6.05, 0.2, 'belt', { conv: [-4, 0] });
    B.sweeper(0, -51, 3.2, 6.35, -1.6, { arms: 2, look: 'baton' });
    B.hint(0, -44, 3, 'Conveyor belts carry you sideways. Jump the baton.');
    B.coin(5.6, 6.9, -55.5);
    B.checkpoint(0, -59.5, 6, 12, 3);
    B.mover(B.box(0, -64.6, 4, 2.6, 6, 0.8, 'train'), { a: [-4, 6, -64.6], b: [4, 6, -64.6], period: 7 });
    B.mover(B.box(0, -68.8, 4, 2.6, 6, 0.8, 'train'), { a: [4, 6, -68.8], b: [-4, 6, -68.8], period: 7 });
    B.mover(B.box(0, -73, 4, 2.6, 6, 0.8, 'train'), { a: [-4, 6, -73], b: [4, 6, -73], period: 7 });
    B.coin(0, 7.3, -68.8);
    // marble under glass
    B.box(0, -86, 20, 20, 6, 9, 'block'); B.checkpoint(0, -77.3, 6, 16, 2.2);
    B.table(0, -86.5, 6, 8.4, { u: -4.8, v: 4.8, hole: [4.7, -4.7], walls: [[-1.6, 1.8, 4.4, 0.25], [1.6, -1.8, 4.4, 0.25]], sig: 'marble' });
    B.box(-7.2, -79.6, 2, 2, 7.2, 1.2, 'block2'); B.box(7.2, -79.6, 2, 2, 7.2, 1.2, 'block2');
    B.hint(0, -79, 5, 'The table tips towards you both. Walk around together and roll the marble into the cup.');
    B.coin(-9, 6.8, -94);
    B.box(-6.25, -96.4, 7.5, 0.8, 11, 5, 'fence'); B.box(6.25, -96.4, 7.5, 0.8, 11, 5, 'fence');
    B.mover(B.box(0, -96.4, 5, 0.7, 11, 5, 'gate'), { mode: 'signal', sig: 'marble', latch: true, key: 'marble', b: [0, 5.8, -96.4], speed: 4 });
    // jack-in-the-box
    B.box(0, -104, 16, 16, 6, 9, 'block2'); B.checkpoint(0, -98.8, 6, 12, 2.5);
    B.jack(-4, -108, 6, 'jack', 21.5); B.plate(4.5, -103, 6, 'jack'); B.plate(4.5, -116, 13.4, 'jack');
    B.hint(4.5, -103, 3, 'Stamp here once your partner is sitting on the jack-in-the-box.');
    B.hint(-4, -106, 3, 'Sit on the lid. Your partner sets it off. Steer onto the tower!');
    B.box(0, -119, 16, 14, 13.4, 17, 'block'); B.checkpoint(-4, -114, 13.4, 7, 3);
    B.hint(4.5, -116, 3, 'One more stamp, for your partner down below.');
    B.coin(-4, 15.5, -108);
    B.exit(0, 13.4, -122);
  },
});

/* 4. Moonlit Forest: Button's lantern, Bean's lullaby */
levels.push({
  id: 'forest', name: 'Moonlit forest', line: 'Button carries the lantern. Bean knows the lullaby. Some paths are only there in the light.', killY: -2.5, theme: 'forest', powers: 'moon',
  build(B) {
    B.view(9, -3.5, 'low'); B.view(-38.6, -54.8, 'top', { far: 16.5, share: true }); B.view(-67.4, -83, 'wide', { el: 0.8, share: true }); B.view(-107.8, -126.2, 'top', { el: 1.05, far: 15.5, share: true }); B.view(-130.5, -144, 'finale', { share: true });
    B.box(0, 0, 13, 13, 0, 4, 'moss'); B.checkpoint(0, 4, 0, 8, 4);
    B.hint(0, -4, 4.5, 'Hold {power} to raise the lantern. Moon petals are solid only in its light.', 'Stay close to the lantern. Out of its light, the petals fade.');
    [[0, -9.4], [2.4, -12.8], [-0.4, -16.2], [-2.6, -19.6], [0, -23]].forEach(([x, z]) => B.ghost(B.disc(x, z, 1.5, 0, 'petal')));
    B.coin(-0.4, 1, -16.2); B.coin(-5.4, 0.8, 3);
    // spinning log
    B.box(0, -32, 13, 14, 0, 4, 'moss'); B.checkpoint(0, -27, 0, 11, 3);
    B.mover(B.beam(0, -47, 2, 15.4, 0, 'log'), { mode: 'spin', period: 5, sleepy: true });
    B.hint(0, -36.5, 4, 'Bean can sing the log to sleep. Cross while it dozes.', 'Press {power} to sing. Wait until the log points across, then sing it to sleep.');
    B.coin(0, 1, -47);
    // two lanes that need each other
    B.box(0, -61.35, 14, 13.2, 0, 4, 'moss'); B.checkpoint(0, -57, 0, 12, 3);
    B.hint(0, -61, 6, 'Take the pink arch. Bean sings your turtles to sleep, your lantern lights the petals for Bean.', 'Take the green arch. Sing when the turtles are up. Button lights your petals.');
    B.box(0, -66, 1.6, 1, 4.6, 4.6, 'hedge'); B.box(-6.4, -66, 1.2, 1, 4.6, 4.6, 'hedge'); B.box(6.4, -66, 1.2, 1, 4.6, 4.6, 'hedge');
    B.box(-3.3, -66, 5, 0.5, 4.4, 4.4, 'archA', { only: 0 }); B.box(3.3, -66, 5, 0.5, 4.4, 4.4, 'archB', { only: 1 });
    [-69.4, -73.2, -77, -80.8].forEach((z, i) => {
      B.mover(B.disc(-3.3, z, 1.45, 0, 'turtle'), { mode: 'dip', b: [-3.3, -4, z], period: 4.2, sleepy: true });
      B.ghost(B.disc(3.3, z, 1.5, 0, 'petal'));
    });
    B.coin(-3.3, 1, -77); B.coin(3.3, 1, -73.2);
    // moonflower and bellflower
    B.box(0, -91.5, 15, 16, 0, 4, 'moss'); B.checkpoint(0, -85.5, 0, 13, 3);
    B.box(-5.6, -95, 3.6, 4, 3.1, 3.1, 'rock'); B.dial('light', -5.6, 3.1, -96, 'lit', { range: 2.6, hold: 6 });
    B.dial('song', 5.4, 0, -95, 'sung', { range: 3, hold: 6 });
    B.hint(0, -90, 5, 'Wake the moonflower with your lantern. Bean can boost you up there.', 'Boost Button up the rock, then sing to the bellflower by the other side of the gate.');
    B.box(-5, -99, 5.4, 0.8, 5.4, 5.4, 'hedge'); B.box(5, -99, 5.4, 0.8, 5.4, 5.4, 'hedge');
    B.mover(B.box(0, -99, 4.6, 0.7, 5.2, 5.2, 'gate'), { mode: 'signal', sig: ['lit', 'sung'], latch: true, key: 'bloom', b: [0, -0.2, -99], speed: 4 });
    // both at once: petals that will not sit still
    B.box(0, -104, 13, 9.4, 0, 4, 'moss'); B.checkpoint(0, -102, 0, 11, 3);
    B.hint(0, -106.5, 4, 'Light and lullaby together. Keep the lantern up while Bean sings the petals still.', 'Drifting petals! Sing when they line up, and stay in the light.');
    [-112, -116, -120, -124].forEach((z, i) => { const s = i % 2 ? -1 : 1; B.mover(B.ghost(B.disc(4 * s, z, 1.55, 0, 'petal')), { a: [4 * s, 0, z], b: [-4 * s, 0, z], period: 5.2, sleepy: true }); });
    B.coin(0, 1, -116);
    B.box(0, -134.5, 14, 17, 0, 4, 'moss'); B.checkpoint(0, -128, 0, 12, 3); B.coin(5.5, 0.8, -139);
    B.exit(0, 0, -136);
  },
});

/* 5. Starlight Sky: low gravity, tied together with a ribbon */
levels.push({
  id: 'sky', name: 'Starlight sky', line: 'It is easy to float away up here, so you tied yourselves together.', killY: -13, theme: 'sky', powers: 'ribbon', gravity: 0.55, tether: 9,
  build(B) {
    B.view(-29.5, -34, 'side', { far: 12.5 }); B.view(-44.8, -63.5, 'side', { far: 14, share: true }); B.view(-76.6, -89, 'top', { el: 0.78, far: 13.5, share: true }); B.view(-89, -103.6, 'top', { el: 1.1, far: 16, share: true }); B.view(-114.8, -134.5, 'round', {}); B.view(-136, -149, 'finale', { share: true });
    B.cyl(0, 0, 6.5, 0, 2, 'cloud'); B.checkpoint(0, 2.5, 0, 9, 6);
    B.hint(0, 1, 4.5, 'You weigh almost nothing here. The ribbon keeps you together.');
    B.disc(-1.5, -11.5, 2.2, 0.4, 'cloud'); B.disc(1.5, -18.5, 2.2, 1, 'cloud'); B.coin(-1.5, 2.4, -11.5);
    B.hint(0, -4.5, 3, 'If you fall, hold {power} to be reeled in to your partner.');
    // reel your partner up a cliff
    B.cyl(0, -28, 6, 0.5, 2.5, 'cloud'); B.checkpoint(0, -26, 0.5, 9, 6);
    B.box(0, -40, 13, 13, 5.9, 5, 'cloudblock'); B.checkpoint(0, -36, 5.9, 11, 4);
    B.hint(0, -31.5, 4, 'Boost one up from the other\'s head. The one below holds {power} to be reeled up.');
    B.coin(5, 6.8, -43);
    // swing from the stars
    B.hook(0, 9.2, -54.5); B.hint(0, -44.5, 3.5, 'Jump at the star and press {power} to grab it. Your partner holds {power} to swing over to you, then hops on across.');
    B.cyl(0, -68, 5.5, 5.9, 2.5, 'cloud'); B.checkpoint(0, -66, 5.9, 9, 6);
    B.coin(0, 9.5, -61);
    // spinning planet and its moons
    B.hint(0, -72.5, 3, 'A little planet, with a comet going round and round. Jump it.');
    B.cyl(0, -83, 5.6, 6.6, 3, 'planet', { spin: 0.35 }); B.sweeper(0, -83, 5.4, 6.85, 1.25, { arms: 1, look: 'comet' }); B.checkpoint(0, -79.8, 6.6, 6, 2.4);
    B.coin(0, 9.8, -83);
    for (let i = 0; i < 3; i++) B.mover(B.disc(0, -96, 1.8, 8, 'moon'), { mode: 'orbit', a: [0, 8, -96], radius: 4.6, phase: i / 3, period: 9 });
    // two stars at the ends of the ribbon
    B.cyl(0, -109, 6, 8.6, 2.5, 'cloud'); B.checkpoint(0, -106, 8.6, 9, 5);
    B.plate(-4, -110, 8.6, 's1', { r: 1.1, star: true }); B.plate(4, -110, 8.6, 's2', { r: 1.1, star: true });
    B.hint(0, -109, 4, 'Both stars at once. The ribbon is just long enough.');
    [[0, -118, 10.4], [4.6, -122.5, 12.6], [0, -127, 14.8], [-4.6, -131.5, 17]].forEach(([x, z, y], i) => {
      const c = B.disc(x, z, 1.9, y - 26, 'starpad'); B.mover(c, { mode: 'signal', sig: ['s1', 's2'], latch: true, key: 'stairs', b: [x, y, z], speed: 9 + i * 2 });
    });
    B.coin(4.6, 14, -122.5); B.coin(-4.6, 18.4, -131.5);
    B.cyl(0, -141, 7, 18.6, 3, 'musicbox'); B.checkpoint(0, -137.5, 18.6, 9, 5);
    B.exit(0, 18.6, -141, { hug: true, r: 3.4 });
    B.hint(0, -140, 6, 'You made it. Stand close and both hold {hug}.');
  },
});
if (typeof module !== 'undefined' && module.exports) module.exports = levels; else root.Levels = levels;
})(typeof window !== 'undefined' ? window : globalThis);
