# Lemon Bay

Was bored over Christmas and built a tiny game to practice decision making, working with swarms of agents and generally doing something multidisciplinary.

[Play the game](https://govind-s-b.github.io/lemon-bay/) · [Wiki](https://govind-s-b.github.io/lemon-bay/wiki/)

Also Lemon Bay is kind of an outdated name. You start off selling lemonade and the first scenery I built was a bay. Now that’s gone but I’m still keeping the name for old times’ sake.

So yeah, this was essentially me practicing a lot of decision making. How do I get a bunch of agents to think divergently and then how do I consolidate all of that and see if I can actually make something good?

The game draws a lot of inspiration from a bunch of really addictive games I’ve played in the past. The exercise for me on the product side was, with fewer elements can I make the game fun?

I like things where emergence shows up. A few rules give you a lot of possibilities, a lot of interesting behaviours, interesting opportunities and interesting restrictions as well.

The game here is very simple. You want to make the most money. And making the most money isn’t just building the biggest, most obvious thing. It depends on what perks you get and where you physically put things in the village.

So a lot of what I was trying to figure out was, okay, with the mechanics I already have, how much more interesting can I make the game? And even if I’m adding a mechanic later down the line, can I get it to play into a bunch of the other ones and have all of that compound? I was also trying to figure out how to do this while keeping myself from adding a bunch of stuff to the game.

I feel like game design and level design are really good exercises for building that product muscle.

The other thing I wanted to figure out was how to guide an agent into discovering good ideas, specifically around engineering optimizations. How do I get it unstuck from an idea basin? And I was curious how much of my own world knowledge actually helps here.

The tl;dr is I was able to contribute quite a bit. I knew code golfing was a thing, I knew about js13kGames and these crazy hyper-optimized games people build for game jams. And with a lot of the games I’ve played in the past I kind of know what optimizations they’ve been doing. I was able to use a lot of that to guide the swarm.

I made it write [WebAssembly by hand](src/scenery/kernels/grain.wat) at one point. I also got it to try building the game in this new language called Blood. Forcing it to do some of these things got it to find new patterns.

I also got to play around with how many agents it makes sense to run in parallel, what the cost of that is, what the economics of it are. Is it actually worth it?

One other thing I was curious about was how much of what I’m saying the model actually gets, how much I’d have to overcorrect and how frustrating that would be for me.

I’ve been using Astra 6.3, jumping between medium and persistence, and I have to say it gets a lot of what I’m saying. The defaults are kind of horrible to work with though. It always has a default that’s good enough and it takes a bunch of work to get it out of that idea basin.

Almost everything is polished. It’s just not polished in the way you want it to be. So you get some slop that actually looks pretty good and then you have to put in a lot of effort to make it distinct.

I was able to guide the visual design quite a bit. There are still a lot of pieces where I kind of gave up. More like, yeah you know what, the default’s okay, it’s good enough, let’s go with it. The number of decisions I had to take was a lot and decision fatigue was setting in.

There are definitely places in the game where you could go, okay, this is the standard mediocre stuff the model would’ve pulled off on someone else’s machine as well.

Structuring the code took very little effort on my part. I think the model kind of knows when to abstract, although I did in the end ask it to do a whole pass on the structure. I feel like it’s able to write code for itself pretty well. I have to get involved when *I* need to understand stuff.

There’s a lot of stuff it just keeps building that’s hidden from you. You kind of have to build the right spaces for the agent to grow into and that’s good enough.

A lot of the conversations I’ve had with it have been about taste. How it looks, how it feels. Even with the code structure a lot of it was me going, okay, I have this obsession and I want it to be this way.

Writing the wiki was also an interesting exercise. I wouldn’t say the writing was horrible but it had these little AI-isms and I’m like, okay, this feels AI-ish.

What I found most helpful there was actually going over it with the agent and having a conversation about how I felt about what it had written. Just stating your feelings is good enough. Although you kind of have to have the words for it and be open to saying what you think is nice and what you don’t like. Once you do that I feel like the models reciprocate a lot better.

But yeah, again, this is a very fast way to get to decision fatigue. So sometimes I just delegate it to the model and leave it be.

I think 1% of the time gets you to a working product with pretty much all the features you wanted. It’s going to feel sloppy and then you’re going to spend 99% of your time slowly polishing it.

That’s my takeaway from the exercise.

## Development

Just ask your agent to figure it out.

Or if you have Python 3 installed, run this from the repo root

```sh
python3 build/serve.py
```

Open [localhost:4175](http://127.0.0.1:4175/).
