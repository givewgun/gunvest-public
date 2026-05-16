# Bug fix and Improvement
<!-- - Fix telegramService.js
    - toomany inconsistency and bug like using snapshot.goalProgress, health.allocationDriftWarnings but no mentioned or value in api what soever. We have to fix the api I think it's important
    - Doens't seems to be sending anything out -->
- Fix reddit sentiment analysis. We have to use reddit api to fetch, may have to register app and credentials etc. Can't directly call get reddit.com/search on deployment.
- Fix war-room data. The data is stored and not cleaned and the number in filter button probably reflected the amount of data in the database. perhaps we should clean some data after 7 days or keep it and fdisplay all on frontend but with pagination.
- "FIFO cost basis computation." But the actual sell logic uses weighted average cost:
    ```
    jsconst avgCost = p.shares > 0 ? p.totalCost / p.shares : 0;
    ```
    - True FIFO requires tracking individual lots with their own purchase price and date, then consuming the oldest lot first. This is
        vanilla average cost. It's not wrong for personal use, but calling it FIFO on your resume and in architecture docs when it isn't
- Broadcasting functions are attached to the Node.js global object:
    ```
    jsglobal.broadcastPortfolioUpdate = broadcastPortfolioUpdate;
    global.broadcastGeopoliticalUpdate = broadcastGeopoliticalUpdate;
    ```

    - This is an antipattern. It creates invisible, implicit coupling between modules — cron jobs call global.broadcastPortfolioUpdate() without any declared dependency. The correct pattern is dependency injection or an event emitter
- Zero tests
- Fat page components, no custom hooks — WarRoom.jsx at 707 lines, logic mixed with rendering.
- No input validation on req.body — still sloppy even for personal use.


# Feature
- Add index or market overall graph on front page
- Add update date when server refresh so that I know data is fresh
- Add  holding and watchlist tickers to sentiment
- THBUSD rate should be dynamic and fetched not hardcode
- Should make news source (and preferably all upstream source) configurable. Like I should be able to add and remove news source. But this might be hard since feed across soruces are not standardize or consistent at all. parsing might be difficult.
- Add authentication or obscure money amount and stock holdings if it's not me so that I can deploy to public as part of my portfolio
- make telegram message and function more useful
- make telegram bot subscribable for other users as well
- INVERSE CRAMER (maybe track his twitter or something idk. Don't know if we can track twitter for free now or not)
- Add testing
<!-- - Sentiment analysis for stocks should default to s&p index first and should have good visualization like a guage or like crypto sentiment
- Sentiment Message should sort the reddit by upvotes like past 1-3 hrs ago (Preferably latest but that rating would not be refelcted yet)  -->
<!-- - Should add graph for Macro Analysis (vix, treasury etc) And the graph should have an indicator telling if this value is good or bad etc. Kind like a guage or chart
    - THis should have reference that industry/finance used as well so that it's consistent when telling if market is good or bad. You can add like tooltips or hyperlink to offical criteria. -->
<!-- - On watchlist, stock I own, or by searching. I should be able to see company full financial like P/E etc. as well with explanation or indicator if it's good ornot
    - THis should have reference that industry/finance used as well so that it's consistent when telling if market is good or bad. You can add like tooltips or hyperlink to offical criteria.
- Maybe have dedicated page for current holdings as well and you can add more info for each one or like click and we have options to see news or financial data -->
<!-- - (TOP PRIORITY) Trump and whitehouse,pentagon, major us gov real-time (or near) event monitoring and telegram alert. Stocks and crypto is sensitive to thesse, like trump truth social or gov policy that highly impact the market. We should also send these event or alert to telegram as well. Use any soruces necessary to mnonitor these to get ahead or the cuve, go for it.
- (TOP PRIORITY) World event, especially war in iran, real-time (or near) event monitoring and telegram alert. Stocks and crypto is sensitive to thesse event ;ike trump truth social or gov policy that highly impact the market.  Use any soruces necessary to mnonitor these to get ahead or the cuve, go for it. Would be nice to have like a live satellite feed for these war event as well and pentagon plan etc. -->

# Deployment
I like to deploy this project, but want it to be free. What to use
-The deployment should be protected on  authentication so that theweb is only available for me and only me for now.
-The deployment should be handled on the github pipeline.
-Since this is the first time deployment. The project should be created for both app and database and the data should be seed. 
- The deployment should run 24/7 or frequently so that the cronjobs will run. IF 24/7 is hard to achieve. I don't mind it run for like 15min every our so that at least all crons jobs will trigger and send something to me.If not possible with free services, then tell me alternative to achieve the same functionality.
-For now there will only be me use, but in the future I might let other people use as well, via google auth.
-This must be all in free tier.
-You must update the atchitecture , adr, and deployment guide as well. The deployment should be expalined in detail so that I can follow by doing manuaaly as well as automatically via pipeline.

Revised Stack with Oracle Cloud
Component	Service
App + cron jobs	Oracle Cloud A1 VM (Docker)
Database	PostgreSQL on same VM
Auth	Password middleware → Google OAuth later
CI/CD	GitHub Actions → SSH deploy to Oracle VM

I already setup orcle cli on my machine and authenticated. You should be able to use it for every tasks now.