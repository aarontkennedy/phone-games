// Everyday 5-letter words for Five Letters: each round's hidden word is one of these, so
// the answer is never obscure. (Guesses are checked against the full word list,
// src/core/dictionary.ts.) Written for this app; keep them common and kind.
export const ANSWERS: readonly string[] = `
about above actor adult after again agree ahead alarm album alert alike alive allow alone
along aloud amber amuse angel anger angle ankle apart apple apply apron arena argue arise
arrow aside asked award aware awful bacon badge baker basic basin batch beach beard beast
began begin being below bench berry bible birth black blade blame blank blast blaze
bleak blend bless blind blink block bloom blown board boast bonus boost booth bored bound
brain brake brand brave bread break brick bride brief bring brisk broad broke brook broom
brown brush build built bunch burst buyer cabin cable camel candy canoe cargo carry carve
catch cause cedar chain chair chalk charm chart chase cheap check cheek cheer chess chest
chick chief child chill chimp china chirp choir chord chose chunk cider civic claim clamp
clash class clean clear clerk click cliff climb cling clock close cloth cloud clown coach
coast cocoa color comet comic coral couch cough count court cover crack craft crane crash
crate crawl crazy cream creek crept crisp cross crowd crown crumb crust cubic curly curve
cycle daily dairy daisy dance dated decay delay dense depth diary dirty disco ditch
diver dizzy dodge doing dough dozen draft drain drama drank drawn dream dress dried drift
drill drink drive drove eager eagle early earth easel eaten eight elbow elder elect empty
enemy enjoy enter entry equal error essay event every exact exist extra fable faint fairy
faith false fancy feast fence ferry fetch fever field fifth fifty fight final first flame
flash fleet flesh float flock flood floor flour fluid flute focus foggy force forge forth
forty found frame fresh fried frost frown froze fruit fudge fully funny gauge ghost giant
given glass glide globe glove going goose grace grade grain grand grant grape graph grasp
grass grave gravy great green greet grill grind groan group grove growl grown guard guess
guest guide habit happy harsh haste hatch haven heart heavy hedge hello hiker hinge hobby
honey honor horse hotel hound house hover human humid humor hurry icing ideal image inner
input issue ivory jelly jewel joint joker jolly judge juice juicy jumbo kayak kebab kitty
knead kneel knife knock known label large laser later laugh layer learn lease least leave
lemon level light limit linen liver llama local lodge loose lower loyal lucky lunch magic
major maker mango maple march marsh match maybe mayor meant medal media melon mercy merry
metal meter might minor minus mirth model moist money month moose moral motor motto mount
mouse mouth movie muddy music nanny nerve never newer night noble noise north notch noted
novel nurse nylon oasis ocean offer often olive onion opera orbit order organ other otter
ought ounce outer owner paint panda panel paper party pasta paste patch pause peace peach
pearl pedal penny perch piano picky piece pilot pinch pitch pizza place plain plane plant
plate plaza plead pluck plumb plump point polar porch pouch pound power press price
pride prime print prize proof proud prove puppy purse quack queen quick quiet quilt quite
quote radar radio raise rally ranch range rapid raven reach ready realm relax reply rider
ridge rifle right rigid rinse river roast robin robot rocky rodeo roost rough round route
royal rugby ruler rumor rural salad salon sandy sauce scale scarf scene scent scone scoop
score scout scrap screw scrub seize sense serve seven shade shake shall shape share shark
sharp shave sheep sheet shelf shell shift shine shiny shirt shock shore short shout shown
shrub sight silly since sixth sixty skate skill skirt skunk slate sleep slice slide slope
small smart smell smile smoke snack snail snake sneak sniff solar solid solve sorry sound
south space spare spark speak speed spell spend spice spicy spike spine spoon sport spray
squad stack staff stage stair stamp stand stare start state steam steel steep stick still
sting stock stone stood stool storm story stove straw strip stuck study style sugar sunny
super sweep sweet swift swing sword table taken taste teach teeth thank theme there thick
thing think third those three threw throw thumb tiger tight timer tired title toast today
token topic torch total touch towel tower toxic trace track trade trail train treat trend
trial tribe trick tried troop truck truly trunk trust truth tulip tutor twice twist uncle
under union unite unity until upper upset urban usual valid value vapor vault verse video
visit vital vivid vocal voice wagon waist watch water whale wheat wheel where which while
whisk white whole widen width woman world worry worth would wound woven wrist write wrong
yacht yeast young youth zebra
`
  .split(/\s+/)
  .filter(Boolean);
