# Put WE PLAN online

You do this once, on a computer. Everything here is free, and nothing asks for a bank
card. Afterwards, every change on `main` is tested and published by itself.

## 1. Create the Supabase project

1. Sign up at [supabase.com](https://supabase.com) and press **New project**.
2. Name it `we-plan`, choose the **Free** plan and the region nearest to you.
3. Create a database password and keep it. You need it in step 4.
4. Open **Project Settings > API Keys** and note two public values:
   - the project URL, such as `https://abcdefghijklmnopqrst.supabase.co`
   - the **publishable** key, which starts with `sb_publishable_`

Never use or share the **secret** key. This app does not need you to copy it anywhere.

## 2. Create the Google login

1. Open the [Google Cloud Console](https://console.cloud.google.com) and create a project
   called `WE PLAN`.
2. Open **Google Auth Platform** and press **Get started**. Enter the app name `WE PLAN`,
   your email address, and choose **External** as the audience.
3. Under **Audience**, press **Publish app**. Otherwise only people you add to a test
   list can sign in. The app asks only for a name, picture and email address.
4. Under **Clients**, press **Create client** and choose **Web application**.
   - Authorised JavaScript origins: `https://osmanchahal.github.io`
   - Authorised redirect URIs: your project URL followed by `/auth/v1/callback`, such as
     `https://abcdefghijklmnopqrst.supabase.co/auth/v1/callback`
5. Keep the **client ID** and **client secret** for the next step.

## 3. Connect Google to Supabase

In your Supabase project, open **Authentication**.

1. Under **Sign In / Providers**, switch on **Google** and paste the client ID and secret.
2. On the same page, switch **Email** off, so Google is the only way in.
3. Under **URL Configuration**, set both of these to
   `https://osmanchahal.github.io/WE-PLAN/`, with the capital letters and the last slash:
   - **Site URL**
   - **Redirect URLs** (press **Add URL**)

## 4. Give GitHub the settings

1. In Supabase, open your **Account > Access Tokens** and generate a token called
   `github`.
2. In this repository on GitHub, open **Settings > Secrets and variables > Actions**.
3. On the **Secrets** tab, add:

   | Name                    | Value                             |
   | ----------------------- | --------------------------------- |
   | `SUPABASE_ACCESS_TOKEN` | the token you just made           |
   | `SUPABASE_DB_PASSWORD`  | the database password from step 1 |

4. On the **Variables** tab, add:

   | Name                       | Value                           |
   | -------------------------- | ------------------------------- |
   | `SUPABASE_URL`             | the project URL from step 1     |
   | `SUPABASE_PUBLISHABLE_KEY` | the publishable key from step 1 |

5. Open **Settings > Pages** and choose **GitHub Actions** as the source.

## 5. Publish

Open **Actions > Check and publish > Run workflow** on the `main` branch. When every step
is green, the app is at <https://osmanchahal.github.io/WE-PLAN/>.

The repository has to stay public, because GitHub hosts pages of private ones only on
paid plans.

## 6. Install it on both phones

**Android:** open the address in Chrome, press the menu, then **Install app**.

**iPhone** (iOS 16.4 or newer):

1. Open the address in **Safari**.
2. Press **Share > Add to Home Screen > Add**.
3. Open WE PLAN **from the new icon**, then sign in. Safari and the installed app do not
   share a sign-in, so signing in before this step has to be done twice.
4. Press **Turn on notifications**. This works only in the installed app.

Then one of you creates a room and shares the code.

## 7. Check it together

These need real phones, so no automatic test covers them:

- [ ] Both people can sign in with Google inside the installed app.
- [ ] Add a task that starts in 3 minutes with the reminder **At the time**, close the
      app, and see the reminder arrive.
- [ ] Set the room's daily summary to a few minutes from now, and see it arrive on both
      phones.
- [ ] Tick a task on one phone while the other shows it.

## If something goes wrong

| Problem                                | What to do                                                                                                            |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Google says `redirect_uri_mismatch`    | The address in step 2.4 must be your own project URL with `/auth/v1/callback`.                                        |
| After Google, a "localhost" page opens | Check the Site URL and Redirect URLs in step 3.3.                                                                     |
| Google says the app is being tested    | Publish it, see step 2.3.                                                                                             |
| No notifications arrive                | In the app, open **Settings > Notifications**. On iPhone, open the app from its icon. Check the phone's own settings. |
| Nothing loads after a long break       | Supabase pauses free projects after about a week without use. Press **Restore** in its dashboard. Nothing is lost.    |
| The publish step fails                 | Its red line says which setting is missing.                                                                           |
