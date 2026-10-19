import type { LearningModule } from './types';

export const MODULES: LearningModule[] = [
  {
    id: 'understanding-money', order: 1, title: 'Understanding Money', pillar: 'Know', minutes: 4,
    summary: 'Money is a tool with three jobs: paying for today, protecting against surprises, and building tomorrow. Most money stress comes from not knowing which job each dirham is doing.',
    sections: [
      { heading: 'Three jobs, one salary', paragraphs: [
        'Every dirham you receive can only do one of three things: cover today (rent, food, transport), protect you against surprises (a hospital bill, a missed month of work), or build your future (savings, skills, investments). Trouble starts when all of it goes to the first job and the other two are left empty.',
        'Take Joseph, a site worker earning AED 1,500 a month. His accommodation is provided, he spends AED 450 on food, AED 100 on his phone, and sends AED 700 home. That leaves AED 250. If he does not decide what that AED 250 is for, it quietly disappears into small purchases. If he decides AED 150 is for a safety fund, it is still there in six months: AED 900 that can cover a flight home or a dental bill.',
      ] },
      { heading: 'Knowing is not the same as guessing', paragraphs: [
        'Ask most people how much they spent last month and they will give a number that is 20 to 40 percent too low. Not because they are careless, but because small, frequent spending is almost invisible: a coffee, a taxi, a top-up, a snack. Writing it down, even for two weeks, changes behaviour on its own. You do not need to cut anything yet. You only need to see it.',
        'This is why Wealth Compass starts with recording, not budgeting. A budget built on guesses fails in the first week. A budget built on two months of real records usually holds.',
      ] },
      { heading: 'The seven questions', paragraphs: [
        'You are in control of your money when you can answer seven questions quickly: How much do I have right now? How much am I earning? Where exactly is it going? Am I living within my means? How much am I saving or investing? Am I moving forward compared with six months ago? And what should I do next?',
        'Each screen in this app exists to answer one of those questions. If a number on screen does not help you answer one of them, you can ignore it. Start with the first three.',
      ] },
    ],
    widget: { type: 'cashflow', title: 'Try it: where does your month go?', intro: 'Enter a rough income and spending. The gap is the money whose job you get to choose.', defaults: { income: 1500, spending: 1250 } },
    quiz: [
      { question: 'What are the three jobs money can do?', options: ['Spend, borrow, lend', 'Cover today, protect against surprises, build the future', 'Earn, save, show off'], correct: 1, explanation: 'Every dirham does one of these three jobs. The goal is to make sure the second and third jobs are not always empty.' },
      { question: 'Why does the app ask you to record spending before building a budget?', options: ['Because budgets are not useful', 'Because most people underestimate spending, and a budget built on guesses fails quickly', 'To sell you a report'], correct: 1, explanation: 'Two weeks of real records beats any amount of guessing.' },
      { question: 'Joseph has AED 250 left each month with no plan for it. What usually happens?', options: ['It accumulates automatically', 'It disappears into small purchases', 'It earns interest'], correct: 1, explanation: 'Money without a job tends to get spent. Giving it a name (safety fund) is what keeps it.' },
    ],
    apply: [{ to: '/expenses', label: 'Record today\'s spending' }, { to: '/', label: 'See your financial picture' }],
  },
  {
    id: 'income-vs-cash-flow', order: 2, title: 'Income vs Cash Flow', pillar: 'Know', minutes: 4,
    summary: 'A big salary is not the same as money left over. Cash flow is what remains after the month has taken its share, and it is the only number that builds wealth.',
    sections: [
      { heading: 'Two nurses, same salary', paragraphs: [
        'Fatima and Grace both earn AED 6,500 as nurses in Abu Dhabi. Fatima shares a flat (AED 1,800), cooks most meals (AED 700), takes the bus (AED 300) and sends AED 1,200 home. After utilities and a few extras she usually has about AED 1,900 left. Grace rents alone (AED 3,500), orders food most days (AED 1,600), uses taxis (AED 900) and has a car loan (AED 1,100). She usually ends the month at zero or slightly below.',
        'Same income. Completely different cash flow. After three years Fatima has about AED 60,000 set aside and Grace has a credit card balance. Income is what you earn. Cash flow is what you keep. Only the second one changes your life.',
      ] },
      { heading: 'Timing matters as much as amount', paragraphs: [
        'Cash flow has a shape within the month. Salary lands on the 25th, rent leaves on the 1st, the remittance goes on the 26th. If the big outflows are bunched together right after payday, the rest of the month feels poor even when the total is fine. Knowing the shape helps you decide when to pay what, and when to move savings out of reach before it gets spent.',
        'Variable earners, such as drivers, freelancers and salespeople on commission, have the opposite problem: income arrives in uneven lumps. The fix is the same tool: record everything, then work from a monthly average rather than from the best month.',
      ] },
      { heading: 'What counts as income, and what does not', paragraphs: [
        'Moving AED 500 from your current account to your savings account is not income and not spending. It is a transfer; your total did not change. Selling an investment is not income either; it converts one asset into cash. The app keeps these separate so your savings rate is honest.',
        'Real income is money that came from outside: salary, business sales, a bonus, a dividend, rent from a property, a gift. Expected income that has not arrived yet is recorded as expected and does not count until it does.',
      ] },
    ],
    widget: { type: 'cashflow', title: 'Try it: income vs what you keep', intro: 'Change the spending slider and watch how quickly the money left over changes, even on the same income.', defaults: { income: 6500, spending: 4600 } },
    quiz: [
      { question: 'Which number actually builds wealth over time?', options: ['Gross salary', 'Cash flow (what is left after the month)', 'The size of your bonus'], correct: 1, explanation: 'Two people with the same salary can have completely different outcomes. The difference is cash flow.' },
      { question: 'You move AED 500 from your bank account to your savings account. In the app this is:', options: ['Income', 'An expense', 'A transfer; your total did not change'], correct: 2, explanation: 'Transfers between your own accounts never change your net worth or your savings rate.' },
      { question: 'A freelancer earned AED 9,000 in a great month and AED 2,000 the next. What should they budget from?', options: ['The best month', 'A monthly average over several months', 'Whatever is in the account today'], correct: 1, explanation: 'Uneven income needs a steady average to plan around.' },
    ],
    apply: [{ to: '/income', label: 'Record your income' }, { to: '/reports', label: 'View your cash flow report' }],
  },
  {
    id: 'how-to-create-a-budget', order: 3, title: 'How to Create a Budget', pillar: 'Control', minutes: 5,
    summary: 'A budget is a decision made in advance so you do not have to make a hundred small decisions under pressure. Start simple, use real numbers, and adjust every month.',
    sections: [
      { heading: 'Start with what is fixed', paragraphs: [
        'List the costs that do not move: rent, the loan instalment, the phone plan, the amount you have promised to send home. For Samuel, a security guard on AED 2,200, that is accommodation (provided), phone AED 60, loan AED 300 and family support AED 800. Fixed: AED 1,160. Everything else, AED 1,040, is where the choices live.',
        'Then list the costs that move but cannot be skipped: food, transport, basic medicine. Samuel spends about AED 500 on food and AED 120 on transport. That leaves AED 420 for wants and savings. Now the budget is just one question: how to split AED 420.',
      ] },
      { heading: 'Pick a method, not a perfect plan', paragraphs: [
        'The 50/30/20 guide says roughly half to needs, 30 percent to wants and 20 percent to saving and debt. It is a starting point, not a law. On AED 2,200, needs are closer to 75 percent and that is not a failure; it is reality. Adjust the percentages to your situation and keep the habit.',
        'Zero-based budgeting gives every dirham a job until nothing is unassigned. Envelope budgeting puts cash (or a digital allowance) into named pots; when the food envelope is empty, you cook what is at home. Choose the one you will actually keep for three months.',
      ] },
      { heading: 'A budget that survives real life', paragraphs: [
        'Build in a small "whatever" category, even AED 50, so an unplanned coffee with a friend does not break the plan. Review once a week for two minutes: what is left in food, what is left in transport. If a category keeps going over, the limit was wrong, not you. Raise it and lower another.',
        'If essentials add up to more than income, no budgeting method fixes that, and the app will not pretend otherwise. That is a signal to look at the biggest fixed cost, usually housing, or at income, not to feel ashamed.',
      ] },
    ],
    widget: { type: 'split', title: 'Try it: split an income', intro: 'Choose an income and adjust the needs percentage. See the suggested amounts for needs, wants and saving.', defaults: { income: 2200, needs: 70, wants: 15 } },
    quiz: [
      { question: 'Which costs should you list first when building a budget?', options: ['Wants, so you know what to cut', 'Fixed costs that do not change month to month', 'Savings'], correct: 1, explanation: 'Fixed costs show how much is truly available for choices.' },
      { question: 'Is the 50/30/20 split a rule everyone must follow?', options: ['Yes, it is a financial law', 'No, it is a starting guide to adapt to your income', 'Only for high earners'], correct: 1, explanation: 'On a modest income, needs often take 70 percent or more. Adjust the percentages and keep the habit.' },
      { question: 'A category goes over budget three months in a row. The best response is:', options: ['Give up budgeting', 'Raise that limit and lower another; the limit was unrealistic', 'Stop spending on it entirely'], correct: 1, explanation: 'Budgets are adjusted, not abandoned.' },
    ],
    apply: [{ to: '/budget', label: 'Create your first budget' }],
  },
  {
    id: 'saving-with-a-small-income', order: 4, title: 'Saving With a Small Income', pillar: 'Control', minutes: 4,
    summary: 'Saving on AED 1,500 is harder than on AED 15,000, but the habit matters more than the amount. Small, automatic, and out of sight beats large and occasional.',
    sections: [
      { heading: 'Pay yourself first, even AED 50', paragraphs: [
        'The usual plan is "save what is left at the end of the month". The end of the month rarely has anything left. Flip it: on the day salary arrives, move the saving amount somewhere you do not spend from, then live on the rest. Rahul, a delivery rider earning about AED 2,000 with tips, moves AED 100 to a separate account on payday. After a year that is AED 1,200 he never missed.',
        'The amount is almost unimportant at the start. AED 50 a month builds the habit; the habit is what later carries AED 500 a month when income grows.',
      ] },
      { heading: 'Find money without cutting joy', paragraphs: [
        'Look for leaks before cutting pleasures. A forgotten subscription (AED 39), daily small shop snacks (AED 8 × 26 days = AED 208), phone data top-ups instead of a plan (AED 60 extra). Together that is often AED 200 to 300 a month on a modest income, found without giving up a single family call or Friday meal.',
        'Remittances deserve a hard look at fees, not amounts. Sending AED 1,000 through a provider charging AED 25 plus a weak rate can cost AED 60 more than a cheaper route. Over twelve transfers that is AED 720, about half a month of saving.',
      ] },
      { heading: 'Make it boring and automatic', paragraphs: [
        'Set a standing instruction with your bank, or if you use cash, keep an envelope that you only open for emergencies. Name the goal: "Flight home", "Sister\'s school fees", "Safety fund". Named money is harder to spend on something else. Track it in the app so you can see it grow; seeing AED 600 become AED 1,200 is what keeps people going.',
      ] },
    ],
    widget: { type: 'compound', title: 'Try it: what does AED 100 a month become?', intro: 'Move the sliders. Even with no return at all, consistency adds up. With a modest return it adds up faster.', defaults: { initial: 0, monthly: 100, rate: 3, years: 5 } },
    quiz: [
      { question: 'When is the best time in the month to move money into savings?', options: ['At the end, from whatever is left', 'On payday, before spending starts', 'Only in months with a bonus'], correct: 1, explanation: 'Pay yourself first. The end of the month rarely has anything left.' },
      { question: 'What matters most when saving on a small income?', options: ['Saving a large amount occasionally', 'Building a consistent habit, even with small amounts', 'Finding a high-return investment first'], correct: 1, explanation: 'The habit carries larger amounts later as income grows.' },
      { question: 'Where is the first place to look for extra saving?', options: ['Family calls and meals with friends', 'Small leaks: forgotten subscriptions, daily snacks, remittance fees', 'Rent'], correct: 1, explanation: 'Leaks are usually AED 200 to 300 a month and cost no joy to fix.' },
    ],
    apply: [{ to: '/goals?new=1', label: 'Create a named savings goal' }, { to: '/expenses', label: 'Find your subscriptions' }],
  },
  {
    id: 'building-an-emergency-fund', order: 5, title: 'Building an Emergency Fund', pillar: 'Protect', minutes: 4,
    summary: 'An emergency fund is the difference between a bad week and a bad year. It turns a surprise into an inconvenience instead of a debt.',
    sections: [
      { heading: 'What an emergency actually is', paragraphs: [
        'A job ending with a visa clock ticking. A parent in hospital back home. A phone that breaks when it is also your work tool. These are emergencies. A sale at the mall, a wedding gift, a new sofa: those are plans, and they belong in a goal, not in the emergency fund.',
        'Without a fund, each of these becomes a loan from a friend, a credit card at 36 percent APR, or a salary advance with fees. With a fund, it becomes a withdrawal you rebuild over the next few months.',
      ] },
      { heading: 'How much is enough', paragraphs: [
        'Count only essential monthly costs: rent, food, transport, utilities, insurance, minimum debt payments and committed family support. For Fatima that is about AED 4,300. Three months of cover is AED 12,900; six months is AED 25,800. Start with one month. One month of cover already stops most small emergencies from becoming debt.',
        'If your job has a notice period and gratuity, you may lean toward three months. If your income is variable or your family depends on you, lean toward six. The app\'s Emergency Fund Planner calculates this from your own essential spending, not from a generic number.',
      ] },
      { heading: 'Where to keep it', paragraphs: [
        'Somewhere boring and reachable: a separate savings account at your bank, not an investment that can fall 20 percent the week you need it, and not cash under a mattress that walks away. It should take a day to access, not a minute (to stop impulse use) and not a month (to be useful).',
        'Once the fund is built, stop adding to it and redirect that monthly amount to the next goal. Refill it only when you use it.',
      ] },
    ],
    widget: { type: 'emergency', title: 'Try it: size your safety net', intro: 'Enter your essential monthly costs and how many months of cover you want.', defaults: { essential: 4300, months: 3, current: 2500 } },
    quiz: [
      { question: 'Which of these is a real emergency fund use?', options: ['A sale on a phone you want', 'A medical bill for a parent back home', 'A friend\'s wedding gift'], correct: 1, explanation: 'Planned or optional spending belongs in a goal, not in the emergency fund.' },
      { question: 'What should the emergency fund target be based on?', options: ['Your full salary', 'Your essential monthly costs times the months of cover you choose', 'A round number like AED 10,000'], correct: 1, explanation: 'Essential costs, not income, decide how long you can last.' },
      { question: 'Where should an emergency fund be kept?', options: ['In shares, so it grows', 'In a separate, easily reached savings account', 'In cash at home'], correct: 1, explanation: 'Reachable within a day, but not something that can lose value or be spent on impulse.' },
    ],
    apply: [{ to: '/goals', label: 'Open the Emergency Fund Planner' }, { to: '/calculators', label: 'Emergency fund calculator' }],
  },
  {
    id: 'good-debt-vs-bad-debt', order: 6, title: 'Good Debt vs Bad Debt', pillar: 'Protect', minutes: 5,
    summary: 'Debt is not always a mistake, but expensive debt for things that lose value is the fastest way to work hard and stay poor. Know the difference, and know your interest rates.',
    sections: [
      { heading: 'The interest rate is the whole story', paragraphs: [
        'A credit card at 36 percent APR charges about 3 percent of the balance every month. Carry AED 5,000 for a year paying only the minimum and you pay roughly AED 1,700 in interest, and the balance barely moves. A personal loan at 8 percent on the same AED 5,000 costs about AED 400 a year. Same debt amount, four times the cost.',
        'Before any borrowing, ask one question: what is the APR, and what will this cost me in dirhams per year? If the seller cannot answer plainly, walk away.',
      ] },
      { heading: 'When debt can be reasonable', paragraphs: [
        'A course that raises your salary by AED 1,000 a month, financed at 7 percent, pays for itself. A sewing machine or a second delivery bike that earns more than its instalment is productive debt. A home in a place you will live for ten years can be reasonable with an affordable mortgage.',
        'Debt for a holiday, a phone upgrade, a wedding beyond your means, or to cover monthly spending that income does not reach, is consumption debt. It does not create anything that pays it back. These are the balances to clear first, and the ones never to roll over.',
      ] },
      { heading: 'Getting out: snowball and avalanche', paragraphs: [
        'List every debt with its balance, rate and minimum payment. Pay all the minimums, then put every extra dirham on one debt. Avalanche chooses the highest rate first and saves the most interest. Snowball chooses the smallest balance first for a quick win that keeps you going. Both work; the one you stick with is the right one.',
        'Family loans with no interest come last mathematically, but relationships are not maths. Agree a schedule, keep it, and record each repayment so there is never a dispute about what is still owed.',
      ] },
    ],
    widget: { type: 'cashflow', title: 'Try it: the cost of minimum payments', intro: 'Enter a balance as "income" and the yearly interest you would pay at 36% as "spending" to see how much a card really costs. (Interest ≈ balance × 0.36.)', defaults: { income: 5000, spending: 1800 } },
    quiz: [
      { question: 'What single number tells you most about how expensive a debt is?', options: ['The monthly instalment', 'The APR (annual interest rate)', 'The name of the bank'], correct: 1, explanation: 'APR decides the dirham cost per year. 36% costs four times more than 8% on the same balance.' },
      { question: 'Which of these is closest to "good" debt?', options: ['A phone upgrade on a credit card', 'A course financed at 7% that raises your income', 'A holiday loan'], correct: 1, explanation: 'Good debt funds something that earns or grows enough to pay itself back.' },
      { question: 'The avalanche method pays off which debt first?', options: ['The smallest balance', 'The highest interest rate', 'The oldest debt'], correct: 1, explanation: 'Avalanche saves the most interest; snowball gives the fastest first win.' },
    ],
    apply: [{ to: '/debts', label: 'Record your debts and compare plans' }, { to: '/calculators', label: 'Debt payoff calculator' }],
  },
  {
    id: 'introduction-to-investing', order: 7, title: 'Introduction to Investing', pillar: 'Grow', minutes: 5,
    summary: 'Investing is buying something today that you expect to be worth more, or to pay you, tomorrow. It is for money you will not need for years, and it always carries the chance of loss.',
    sections: [
      { heading: 'Saving protects. Investing grows. Both are needed.', paragraphs: [
        'Savings in a bank account are safe but barely grow; at 3 percent inflation, AED 10,000 kept in cash buys about AED 7,400 worth of goods in ten years. Investing is how money keeps pace with prices and, over long periods, grows beyond them. The price of that growth is that the value moves up and down, sometimes sharply.',
        'The order matters: first a small emergency fund, then expensive debt cleared, then investing. Investing AED 500 while carrying a card at 36 percent is like filling a bucket with a hole in it.',
      ] },
      { heading: 'What ordinary people can invest in', paragraphs: [
        'Fixed deposits and government T-bills: low risk, modest, predictable. Index funds and ETFs: a single purchase that owns hundreds of companies, available in small amounts through regulated brokers; the long-run returns of broad markets have historically been higher than savings rates but with real drops along the way. Gold: a traditional store of value that does not pay income. Property: can pay rent, but is illiquid and comes with costs. Your own business or skills: often the highest return available to a working person.',
        'Things to avoid: anything promising fixed high returns with "no risk", schemes where you earn by recruiting others, and investments you cannot explain in one sentence to a friend.',
      ] },
      { heading: 'Rules that protect beginners', paragraphs: [
        'Only invest money you will not need for at least five years. Prefer low fees; fees are the one thing you fully control. Put in a fixed amount every month rather than trying to pick the perfect moment. Write down why you bought something; the app\'s investment journal is for exactly this. And never invent a price: record what your statement says, when it said it.',
        'None of this is advice to buy any specific thing. It is a framework for asking better questions before you do.',
      ] },
    ],
    widget: { type: 'compound', title: 'Try it: a monthly plan over time', intro: 'A fixed monthly amount, a long horizon and an assumed return. Change the return to 0% to see what consistency alone does, then try a modest rate. Returns are assumptions, never promises.', defaults: { initial: 1000, monthly: 300, rate: 6, years: 15 } },
    quiz: [
      { question: 'What should come before investing?', options: ['A large salary', 'A small emergency fund and clearing expensive debt', 'A tip from a friend'], correct: 1, explanation: 'Investing while carrying 36% debt is filling a bucket with a hole in it.' },
      { question: 'Which is a warning sign of a bad investment?', options: ['Low fees', 'A promise of high fixed returns with no risk', 'Owning many companies at once'], correct: 1, explanation: 'Real returns come with real risk. "Guaranteed high return" is the language of scams.' },
      { question: 'How long should money be committed before it is invested in markets?', options: ['One month', 'At least five years', 'Until the next bonus'], correct: 1, explanation: 'Short-term money belongs in savings, not in something that can drop 20% in a bad year.' },
    ],
    apply: [{ to: '/investments', label: 'Record what you already own' }, { to: '/calculators', label: 'Compound growth calculator' }],
  },
  {
    id: 'risk-and-return', order: 8, title: 'Risk and Return', pillar: 'Grow', minutes: 4,
    summary: 'Higher expected returns always come with higher chances of loss. The skill is matching the risk to when you need the money and to how well you sleep.',
    sections: [
      { heading: 'There is no free lunch', paragraphs: [
        'A fixed deposit at 4 percent is boring because it is safe. A fund of small companies might return 12 percent one year and lose 30 percent the next. Nobody offers 12 percent with the safety of 4 percent; when someone does, something is hidden. Return is the payment you receive for accepting uncertainty.',
        'The useful question is not "what is the best investment" but "how much uncertainty can I carry for this particular money?" Money for your daughter\'s school fees in September cannot carry much. Money for retirement in 25 years can carry a lot.',
      ] },
      { heading: 'Diversification: the one real free lunch', paragraphs: [
        'Owning one company means one bad decision by one manager can take most of your money. Owning 500 companies through an index fund means a bad year for one is a rounding error. Spreading across types (cash, bonds, shares, perhaps gold) and across places (not only your home country) reduces the chance that everything falls at once.',
        'Diversification does not remove the ups and downs of markets, but it removes the risk of being wiped out by one bet. For most people that is the risk that actually matters.',
      ] },
      { heading: 'Know yourself honestly', paragraphs: [
        'Imagine your AED 20,000 becomes AED 14,000 in three months. Would you sell in panic, or hold and keep contributing? If the honest answer is "sell", take less risk, because selling at the bottom is the most common way people turn a temporary loss into a permanent one. Risk tolerance is not about courage; it is about what you will actually do at 2 a.m. after reading the news.',
      ] },
    ],
    widget: { type: 'compound', title: 'Try it: same money, different assumptions', intro: 'Compare a cautious 3% assumption with an optimistic 9%. Notice the gap, then remember the higher figure comes with bigger drops along the way.', defaults: { initial: 5000, monthly: 200, rate: 3, years: 10 } },
    quiz: [
      { question: 'An offer promises 15% a year with "zero risk". What is the most likely truth?', options: ['It is a great deal', 'Something is hidden; return always comes with risk', 'It is a government bond'], correct: 1, explanation: 'Return is payment for accepting uncertainty. Nobody pays high returns for none.' },
      { question: 'What does diversification protect you from?', options: ['All losses', 'Being wiped out by one bad bet', 'Inflation'], correct: 1, explanation: 'Markets still move, but one failure no longer takes everything.' },
      { question: 'Money needed for school fees in nine months should be:', options: ['In shares for growth', 'In safe, reachable savings', 'In gold'], correct: 1, explanation: 'Short horizons cannot carry market risk.' },
    ],
    apply: [{ to: '/investments', label: 'Check your allocation' }],
  },
  {
    id: 'compound-growth', order: 9, title: 'Compound Growth', pillar: 'Grow', minutes: 4,
    summary: 'Compounding means growth earns growth. It feels slow for years and then surprisingly fast, which is why starting early and not interrupting it matter more than the amount.',
    sections: [
      { heading: 'Growth on growth', paragraphs: [
        'Put AED 10,000 somewhere earning 6 percent a year. After year one you have AED 10,600. In year two you earn 6 percent on AED 10,600, not on AED 10,000, so AED 636. The extra AED 36 seems trivial. After 12 years the money has doubled; after 24 years it has quadrupled, and most of that came in the later years. The curve bends upward.',
        'The same maths works against you with debt: a card balance at 36 percent doubles in about two years if untouched. Compounding does not care which side of it you are on.',
      ] },
      { heading: 'Time beats amount', paragraphs: [
        'Amina starts at 25, investing AED 300 a month for 10 years and then stops: AED 36,000 contributed. Omar starts at 35 and invests AED 300 a month for 30 years: AED 108,000 contributed. At an assumed 7 percent, by age 65 Amina\'s pot is slightly larger than Omar\'s, even though she put in a third of the money. Her ten early years did more than his thirty later ones.',
        'This is not a reason to feel late. It is a reason to start this month rather than next year, with whatever amount is realistic.',
      ] },
      { heading: 'What stops compounding', paragraphs: [
        'Withdrawals, high fees and inflation. A 2 percent annual fee on a fund earning 7 percent takes almost a third of the final amount over 30 years. Inflation at 3 percent means the "real" growth is closer to 4 percent. The Compound Growth calculator shows both effects; use it with honest numbers and treat every projection as a what-if, not a forecast.',
      ] },
    ],
    widget: { type: 'compound', title: 'Try it: watch the curve bend', intro: 'Set a long horizon and compare contributed money with the projected balance. Then add a fee and watch what it costs.', defaults: { initial: 10000, monthly: 300, rate: 7, years: 25 } },
    quiz: [
      { question: 'Why does compounding feel slow at first and fast later?', options: ['Because banks delay payments', 'Because growth earns growth, so the curve bends upward over time', 'Because inflation falls'], correct: 1, explanation: 'Each year\'s return is calculated on a bigger base.' },
      { question: 'Amina invests for 10 years early; Omar invests three times as much over 30 years starting later. Who ends with more at 65 (assumed 7%)?', options: ['Omar, he contributed more', 'Roughly Amina, her early years compounded longer', 'They are exactly equal'], correct: 1, explanation: 'Time in the market beats the amount put in.' },
      { question: 'Which quietly destroys compounding the most?', options: ['Monthly contributions', 'High fees and withdrawals', 'Keeping records'], correct: 1, explanation: 'A 2% fee can remove a third of the final pot over 30 years.' },
    ],
    apply: [{ to: '/calculators', label: 'Compound growth calculator' }, { to: '/goals?new=1', label: 'Set a long-term goal' }],
  },
  {
    id: 'assets-vs-liabilities', order: 10, title: 'Assets vs Liabilities', pillar: 'Build', minutes: 4,
    summary: 'An asset puts money in your pocket or holds value; a liability takes money out. Wealth is built by collecting the first kind and limiting the second.',
    sections: [
      { heading: 'The pocket test', paragraphs: [
        'Ask of anything you own or owe: does this put money into my pocket, or take money out? Savings, a fixed deposit, shares that pay dividends, a room you rent out, a bike that earns deliveries: money in. A car loan, a credit card balance, a phone on instalments: money out, every month, for years.',
        'Some things are both. A car is an asset on paper (it could be sold) but a liability in practice (insurance, fuel, repairs, loss of value). The app lets you record its value as an illiquid asset and its loan as a liability, so you see the true picture rather than a comforting one.',
      ] },
      { heading: 'Liquid and illiquid', paragraphs: [
        'Liquid assets can become cash within days without losing value: bank balances, money market funds, most listed ETFs. Illiquid assets take months and may sell for less than you hope: land back home, a share in a family business, jewellery. Both count toward net worth, but only liquid assets pay this month\'s rent. Never let an impressive illiquid number make you feel safer than your bank balance says you are.',
      ] },
      { heading: 'Collecting assets on a working salary', paragraphs: [
        'Daniel, a chef on AED 4,000, bought a second-hand scooter for AED 1,800 and takes delivery orders on his evening off, earning around AED 600 a month. That is an asset with a return of over 300 percent a year. Not every asset is on a stock exchange. Skills, tools and small side businesses are often the best assets available to a working person, and they appear in the Projects module so you can track whether they really pay.',
      ] },
    ],
    widget: { type: 'networth', title: 'Try it: assets minus liabilities', intro: 'Enter rough values for what you own and owe. The result is your net worth; watch how paying down a debt moves it just as much as saving.', defaults: { cash: 8000, other: 12000, debts: 6500 } },
    quiz: [
      { question: 'What is the quickest test of whether something is an asset or a liability?', options: ['How expensive it was', 'Whether it puts money in your pocket or takes it out', 'Whether it looks impressive'], correct: 1, explanation: 'A financed car takes money out every month; a rented-out room puts money in.' },
      { question: 'Which asset can pay this month\'s rent?', options: ['Land in your home town', 'A bank balance', 'A share in a cousin\'s shop'], correct: 1, explanation: 'Only liquid assets are useful in an emergency.' },
      { question: 'Daniel\'s AED 1,800 scooter earns AED 600 a month. It is:', options: ['A liability, because it cost money', 'A productive asset with a very high return', 'Neither'], correct: 1, explanation: 'Tools and skills are often the best assets available to a working person.' },
    ],
    apply: [{ to: '/networth', label: 'Add your assets and liabilities' }],
  },
  {
    id: 'understanding-net-worth', order: 11, title: 'Understanding Net Worth', pillar: 'Build', minutes: 4,
    summary: 'Net worth is everything you own minus everything you owe. It is the scoreboard for financial progress, and it has nothing to do with your worth as a person.',
    sections: [
      { heading: 'One number, honestly calculated', paragraphs: [
        'Add up cash, savings, investments at their current value, and other assets at a realistic selling price. Subtract every debt. Hassan, a technician on AED 5,500, has AED 9,000 in the bank, AED 14,000 in a fixed deposit, a car worth AED 22,000 with AED 15,000 still owed on it, and AED 3,000 on a credit card. Net worth: 9,000 + 14,000 + 22,000 − 15,000 − 3,000 = AED 27,000.',
        'A negative net worth is common early on and is not shameful. A student loan or a first car loan puts many people below zero. What matters is the direction over the next twelve months.',
      ] },
      { heading: 'Why it beats income as a measure', paragraphs: [
        'Income shows what came in this month; net worth shows what all the months so far have added up to. It captures saving, debt repayment and growth together. Paying AED 500 of a loan raises net worth exactly as much as saving AED 500. That is why the app treats debt principal as wealth-building, not as spending.',
        'Count each dirham once. Money earmarked for a goal is still inside your savings account; it is not an extra asset. Investments are counted at their last recorded valuation, not at what you hope they will be worth.',
      ] },
      { heading: 'Tracking it over time', paragraphs: [
        'Check it monthly, not daily. Markets wobble and valuations are estimates; a monthly snapshot smooths the noise and shows the trend. Wealth Compass records a snapshot whenever you open the Net Worth screen, so after a few months you get a real line, not a guess. If it rises most months, you are winning, whatever the absolute number is.',
      ] },
    ],
    widget: { type: 'networth', title: 'Try it: Hassan\'s balance sheet', intro: 'Change the numbers and see how the result moves. Paying down the card and saving the same amount move it equally.', defaults: { cash: 23000, other: 22000, debts: 18000 } },
    quiz: [
      { question: 'Net worth is:', options: ['Your salary times twelve', 'What you own minus what you owe', 'The value of your investments'], correct: 1, explanation: 'All assets, at realistic values, minus all liabilities.' },
      { question: 'Repaying AED 500 of loan principal changes net worth by:', options: ['Nothing', '+AED 500, the same as saving AED 500', '−AED 500'], correct: 1, explanation: 'Cash falls by 500 and debt falls by 500; the net effect is +500 compared with spending it.' },
      { question: 'How often is it useful to check net worth?', options: ['Every day', 'Monthly, to see the trend', 'Once a decade'], correct: 1, explanation: 'Monthly snapshots smooth the noise and reveal the direction.' },
    ],
    apply: [{ to: '/networth', label: 'See your net worth' }, { to: '/reports', label: 'Net worth statement' }],
  },
  {
    id: 'building-long-term-wealth', order: 12, title: 'Building Long-Term Wealth', pillar: 'Build', minutes: 5,
    summary: 'Wealth is not a lottery or a single clever move. It is a small set of habits repeated for years: spend less than you earn, protect the gap, invest it sensibly, and keep going.',
    sections: [
      { heading: 'The five pillars, in order', paragraphs: [
        'Know your money: record it. Control it: budget and cut leaks. Protect it: an emergency fund, insurance where it matters, no expensive debt. Grow it: regular investing in things you understand. Build: keep doing all four for a decade. Most people try to jump to step four without the first three and are knocked back by the first emergency.',
        'Progress is uneven. There will be months when a family need wipes out the savings plan. That is not failure; it is what the safety net was for. Rebuild it and continue.',
      ] },
      { heading: 'A realistic ten-year picture', paragraphs: [
        'Grace, a teacher on AED 7,000, saves and invests AED 1,200 a month (17 percent) into a mix of a fixed deposit and a low-cost global index fund, and clears her AED 12,000 card debt in the first year. Assuming a blended 5 percent return, after ten years she has around AED 180,000, of which about AED 144,000 is money she put in. The return helped; the habit did most of the work.',
        'That amount is a deposit on a small flat, three years of a child\'s university fees, or the capital to start a business without borrowing. None of it required a windfall.',
      ] },
      { heading: 'Protect the plan from yourself and others', paragraphs: [
        'Automate contributions so willpower is not needed every month. Keep a written plan, even a paragraph, and reread it before any big money decision. Be careful with lending to friends; give what you can afford to lose and call it a gift. Say no to "opportunities" that need an answer today. Review the whole picture every quarter in the Reports module, and adjust the plan, not the principle.',
        'Finally, keep learning. The Academy is a start; your own records over the next year will teach you more than any course about what works for you.',
      ] },
    ],
    widget: { type: 'compound', title: 'Try it: Grace\'s ten years', intro: 'AED 1,200 a month at an assumed 5% for ten years. Change the inputs to match your own situation. Assumptions, not promises.', defaults: { initial: 0, monthly: 1200, rate: 5, years: 10 } },
    quiz: [
      { question: 'In what order are the pillars meant to be built?', options: ['Grow first, then protect', 'Know, Control, Protect, Grow, Build', 'Any order works equally'], correct: 1, explanation: 'Skipping the first three means the first emergency undoes the investing.' },
      { question: 'In Grace\'s ten-year example, most of the final amount came from:', options: ['Investment returns', 'Her own consistent contributions', 'A bonus'], correct: 1, explanation: 'Returns help, but the habit does most of the work in the first decade.' },
      { question: 'A friend offers an investment that must be decided today. The wise move is:', options: ['Decide today', 'Say no; genuine opportunities survive a week of thinking', 'Borrow to join'], correct: 1, explanation: 'Urgency is a pressure tactic, not a feature of good investments.' },
    ],
    apply: [{ to: '/challenge', label: 'Start the 30-Day Challenge' }, { to: '/reports', label: 'Review your annual picture' }],
  },
];

export const PILLARS: { key: LearningModule['pillar']; label: string; color: string }[] = [
  { key: 'Know', label: 'Know', color: '#2563eb' },
  { key: 'Control', label: 'Control', color: '#087f63' },
  { key: 'Protect', label: 'Protect', color: '#b7791f' },
  { key: 'Grow', label: 'Grow', color: '#7c3aed' },
  { key: 'Build', label: 'Build', color: '#d9bc76' },
];

export function moduleById(id: string) {
  return MODULES.find((m) => m.id === id);
}
