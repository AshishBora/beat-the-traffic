# TODOs


## Traction:
1. Send to friends and family
2. Is this indexed by Google?
3. Ads?


## Features
1. Push Notifications:
\
\
Prompt: Add an option for the user to select notification method. Based on the user's choice, we want to send only that type of notification to the user. The current alerting method should be the default option. This UI element should only be exposed in testing mode. There should be two options: 

    1. alert with sound: this is the current implementation
    2. push notifications sent to the user's device (should work in Chrome, Firefox, and Safari). Make sure it works on web, android, and iOS. 

2. Show “time when last checked”

3. Show “will check again in X minutes"

4. If user changes threshold after monitiring starts, we should use the new value of threshold.

5. Current Location: Add a "Use my current location" button for the origin field, leveraging the browser's geolocation API.

6. How are alerts delivered? The text says "Get an alert..." but it doesn't specify the method. Is it a browser notification, email, SMS? Make this clear (e.g., "Get a browser alert...").

7. Direct Input: Allow users to directly input the time threshold (e.g., by clicking on "30 min" and typing a number) in addition to using the slider. This provides more precision.

8. Show last monitored ETAs as a list / graph


## Codebase:

1. Extract out a LocationSearch component
2. Extract out a MapComponent
3. Extract out a notificationService