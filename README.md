# Paw Society — Sunny Stadium

This is a little racing game. Four pets run an 80-unit track: you, Mochi, Pixel, and Bruno. Along the way there are hurdles, bananas, puddles, and speed pads that flash green and red.

The race itself is run by the Python files that were already in this folder. The web page draws the race and asks Python to take the next step.

## How a race works

1. You open the page. The browser asks the Python server to start a race.
2. The server builds a course from a seed. The same seed always makes the same hurdles, bananas, pads, and GO time.
3. The race moves in ticks. A tick is one small step of time.
4. On each tick, someone picks one move for your pet: coast, jump, or grab.
5. `stadium.py` then moves all four pets. It checks jumps, bananas, pads, water, and who is ahead.
6. The page draws the new positions, the obstacles, and the places.
7. When the pets finish, or the race runs out of time, the results card shows the podium, coins, and the moves that were played.

You can pick who chooses your pet’s move:

- **You drive.** Space jumps. F grabs a banana or steps on a pad.
- **Neural net.** The trained network in `weights.npz` looks at the race and picks the move.
- **Scripted.** A short list of rules picks the move.

Mochi, Pixel, and Bruno always use those same rules. They still finish at different times, because each one has its own pace and sometimes makes a random move.

## What “scripted racer” means

The scripted racer is not a neural network. It is the function `heuristic_action()` in `stadium.py`. Each tick it follows plain rules:

- Wait for GO, then jump to start.
- Jump when a hurdle is close enough that the next step would hit it.
- Grab a banana when the pet is close to it.
- Step on a speed pad only while the pad is green.
- If the pet is in the water, jump out when the next hurdle is not right on top of it.
- Otherwise, coast.

## What kind of neural network this is

The network lives in `policy.py`. It is a small feedforward network written in NumPy. It does not use PyTorch or TensorFlow.

It is called an actor-critic. That means it has two jobs:

- The **actor** picks the move. It gives a chance for coast, jump, and grab. In a race, the pet takes the move with the highest chance.
- The **critic** guesses how well the race is going. The AI Brain panel shows that guess as the predicted value.

The network sees 22 numbers about the race. Those numbers include where the pet is, whether GO has flashed, whether the pet is in the water or in the air, how far the next obstacle is, what kind of obstacle it is, whether a jump window is open, and where the other pets are.

Those 22 numbers go through two hidden layers. Each hidden layer has 64 units. Then the actor turns that into the three move chances, and the critic turns it into one value.

## How the network was trained

Training is supervised imitation. The network learns by copying the scripted racer. It watches examples of the right move. It does not learn by trying random moves and collecting rewards.

`python3 train.py` does this:

1. A fresh network is created. Its weights start as small random numbers.
2. The scripted racer runs 800 races. On every tick, the trainer saves the 22 race numbers and the move the rules chose.
3. The network studies those saved examples for 8 passes. Each pass shuffles the examples and shows them in groups of 512.
4. After each group, the trainer nudges the weights so the actor is more likely to pick the same move the rules picked. Rare moves, like jump and grab, count a bit more, so the network does not just learn to coast.
5. After each pass, the network races 80 courses. The trainer prints how often the actor matched the examples, and how often the pet won.
6. At the end, the network races 200 new courses it did not train on. Then the weights are saved to `weights.npz`.

Only the actor is taught during this practice. The critic’s guess is not updated by those examples. The race page still shows the critic’s number, but the part that was trained to copy the script is the actor.

The Training page uses the same kind of practice. It can do a shorter run, and it shows the progress while the server stays up. Before it saves, it copies the old weights to `weights.backup.npz`.

## How well the network does

The saved network in `weights.npz` was checked on 200 races. On those courses it chose the same move as the scripted racer 99.5% of the time. It matched every jump and every grab, and it missed a few coasts.

It finished first, alone, in 87% of those races. The scripted racer did the same in 88% of the same races. The two racers are very close. A solo first place is what pays the 300 coins.

## How to start it

You need Python 3.11 or newer, and Node 18 or newer.

```bash
cd paw_net
python3 -m pip install -r requirements.txt
cd web && npm install
```

Then, from the `paw_net` folder, start both servers:

```bash
./dev.sh
```

Or start them in two terminals:

```bash
python3 -m server
```

```bash
cd web && npm run dev
```

Open http://127.0.0.1:5173 in your browser.

## Controls

- Space, a click on the track, or the Jump button: jump
- F, E, or the Grab button: pick up a banana or use a speed pad
- P: pause
- Enter on the results card: race again

Jump when the lights say GO. If you jump too early, you get a false start. Jump over a hurdle at the right moment, or you land in the water.

Chill, Race, and Turbo only change how fast the picture updates. The race itself stays the same.

## The older command-line tools

These still work the same way:

```bash
python3 play.py --seed 7
python3 train.py
python3 -m unittest test_stadium.py test_server.py
```

`python3 play.py` loads `weights.npz` and prints one race in the terminal. `python3 train.py` trains for 800 practice races and 8 passes, then saves over `weights.npz`.
