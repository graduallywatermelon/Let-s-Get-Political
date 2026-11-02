package lgp.api;

import java.util.concurrent.CountDownLatch;
import lgp.db.Db;
import lgp.db.Migrator;
import lgp.db.Seed;
import lgp.io.Env;

public class ApiMain {

	public static void main(String[] args) throws Exception {
		Env.load(".env");
		System.out.println("LET'S GET POLITICAL  -  the web floor");

		// mysql often wakes a second after this program does, so wait for it rather than quit on the spot
		long stopTrying = System.currentTimeMillis() + Env.getInt("DB_WAIT_SECONDS", 45) * 1000L;
		long nap = 1000;
		while (true) {
			try {
				Db.connect();
				System.out.println("mysql is open: " + Env.where());
				break;
			} catch (Db.DbDown e) {
				if (System.currentTimeMillis() >= stopTrying) {
					System.out.println("could not open mysql: " + e.getMessage());
					System.out.println(
							"fix: DB_USER / DB_PASS in .env, driver jar in the lib folder, MySQL service running");
					System.exit(1);
					return;
				}
				System.out.println("mysql is not answering yet, trying again in " + nap / 1000 + "s");
				Thread.sleep(nap);
				nap = Math.min(nap * 2, 5000);
			}
		}

		Migrator.migrate(Env.get("SQL_DIR", "sql_web"));
		Seed.run();

		int swept = Signer.sweep();
		if (swept > 0) {
			System.out.println("swept " + swept + " idle seat(s)");
		}

		final ApiServer api = new ApiServer(Env.getInt("API_PORT", 8080));
		api.start();
		System.out.println("try: curl http://127.0.0.1:" + Env.getInt("API_PORT", 8080) + "/api/health");
		System.out.println("ctrl-c to stop");

		Runtime.getRuntime().addShutdownHook(new Thread(() -> {
			api.stop();
			Db.close();
			System.out.println("closed");
		}));

		new CountDownLatch(1).await();
	}
}
