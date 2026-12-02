package lgp.db;

import static org.junit.jupiter.api.Assertions.*;

import java.util.concurrent.CountDownLatch;
import java.util.concurrent.atomic.AtomicInteger;

import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Assumptions;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

import lgp.io.Env;

/**
 * The database half, against a real mysql. Everything created here is named junit-... and deleted
 * again, and if mysql is not answering the set is skipped rather than failed.
 */
class DbVoteTest {

	private static boolean open;

	private long citizen;

	@BeforeAll
	static void openTheFloor() {
		Env.load(".env");
		try {
			Db.connect();
			open = true;
		}
		catch (Exception e) {
			open = false;
		}
		Assumptions.assumeTrue(open, "mysql is not answering on the settings in .env - start it and run again");
	}

	@AfterAll
	static void closeTheFloor() {
		if (open && Db.up()) {
			Db.close();
		}
	}

	@AfterEach
	void tidyUp() {
		if (citizen != 0) {
			Db.upd("delete from votes where user_id=?", citizen);
			Db.upd("delete from comments where user_id=?", citizen);
			Db.upd("delete from sessions where user_id=?", citizen);
			Db.upd("delete from users where id=?", citizen);
			citizen = 0;
		}
	}

	private long citizenCalled(String tag) {
		citizen = Db.ins("insert into users(username,display_name,standing) values(?,?,?)", tag, "JUnit " + tag,
				"test bench");
		return citizen;
	}

	private static long anOpenDivision() {
		Long id = Db.one("select id from bills where status='OPEN' and closes_at > (unix_timestamp()*1000) order by id limit 1",
				rs -> rs.getLong(1));
		Assumptions.assumeTrue(id != null, "no division is open on this floor at the moment");
		return id.longValue();
	}

	@Test
	void theBoardIsThereToBeRead() {
		assertTrue(Db.count("bills") > 0);
		assertTrue(Db.count("users") >= 0);
	}

	@Test
	void oneGivesNullRatherThanAnEmptyRow() {
		assertNull(Db.one("select id from users where username=?", rs -> rs.getLong(1), "nobody-called-this"));
	}

	@Test
	void aParameterKeepsAQuoteInsideANameIntact() {
		long me = citizenCalled("junit-quote-" + System.nanoTime());
		Db.upd("update users set display_name=? where id=?", "O'Neill \"the clerk\"", me);
		assertEquals("O'Neill \"the clerk\"", Db.one("select display_name from users where id=?", rs -> rs.getString(1), me));
	}

	@Test
	void aTransactionThatThrowsLeavesNothingBehind() {
		long me = citizenCalled("junit-rollback-" + System.nanoTime());
		final long bill = anOpenDivision();
		long before = Db.count("comments");
		assertThrows(RuntimeException.class, () -> Db.tx(() -> {
			Db.ins("insert into comments(target_type,target_id,user_id,author,body) values('BILL',?,?,?,?)", bill, me,
					"junit", "this one gets rolled back");
			throw new IllegalStateException("the floor dropped mid-sentence");
		}));
		assertEquals(before, Db.count("comments"));
	}

	@Test
	void oneCitizenIsOneVoteHoweverManyBellsRingAtOnce() throws Exception {
		long me = citizenCalled("junit-race-" + System.nanoTime());
		final long bill = anOpenDivision();
		final int bells = 6;
		CountDownLatch go = new CountDownLatch(1);
		AtomicInteger broken = new AtomicInteger();
		Thread[] ushers = new Thread[bells];
		for (int i = 0; i < bells; i++) {
			final String side = i % 2 == 0 ? "AYE" : "NAY";
			ushers[i] = new Thread(() -> {
				try {
					go.await();
					Db.tx(() -> {
						Db.upd("delete from votes where bill_id=? and user_id=?", bill, me);
						Db.ins("insert into votes(bill_id,user_id,choice) values(?,?,?)", bill, me, side);
						return null;
					});
				}
				catch (Exception e) {
					broken.incrementAndGet();
				}
			});
			ushers[i].start();
		}
		go.countDown();
		for (Thread t : ushers) {
			t.join(20000);
		}
		assertEquals(0, broken.get(), "six calls on one division should leave nobody broken");
		Long rows = Db.one("select count(*) from votes where bill_id=? and user_id=?", rs -> rs.getLong(1), bill, me);
		assertEquals(1L, rows.longValue(), "one citizen, one row, whatever order they arrived in");
	}

	@Test
	void countsAgreeWithTheRowsTheyCount() {
		long votes = Db.count("votes");
		Long counted = Db.one("select count(*) from votes", rs -> rs.getLong(1));
		assertEquals(votes, counted.longValue());
	}
}
